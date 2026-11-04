import * as http from 'node:http';
import * as https from 'node:https';
import { randomBytes } from 'node:crypto';
import { AuthChallenge, basicHeader, digestHeader, pickChallenge } from './digest';
import { buildMultipart } from './multipart';
import { toIsapiTime } from './time';
import { escapeXml, looksLikeXml, ResponseStatusInfo, xmlResponseStatus, xmlTag } from './xml';
import {
  AcsEventInfo,
  AttendanceFlags,
  DeviceInfo,
  DeviceUserInfo,
  IsapiError,
  IsapiResponse,
  IsapiTarget,
  StepResult,
} from './isapi.types';

const DEFAULT_TIMEOUT_MS = 10_000;
/**
 * Hikvision nonce'ni ~60 soniyada eskirtiradi va eskirgan nonce'ga challenge'siz 401 qaytaradi
 * (real DS-K1T343 da tekshirilgan). Bunday 401 noto'g'ri login urinishi sifatida hisoblanib, akkaunt
 * bloklanishi mumkin — shuning uchun eski nonce bilan oldindan urinilmaydi, yangi handshake qilinadi.
 */
const NONCE_TTL_MS = 25_000;
const PAGE_SIZE = 30;
const MAX_PAGES = 5_000;
const NAME_MAX_LENGTH = 32;

const UNREACHABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'ECONNABORTED',
]);

interface RawResponse extends IsapiResponse {
  authenticate: string[];
}

interface RequestOptions {
  body?: string | Buffer;
  contentType?: string;
  timeoutMs?: number;
}

/** Tugma guruhlari: keyCfg raqamlari va tugma rejasi (planTemplate/weekPlan) raqami. */
const ATTENDANCE_GROUPS: {
  flag: keyof AttendanceFlags;
  property: string;
  plan: number;
  keys: { no: number; status: string; label: string }[];
}[] = [
  {
    flag: 'check',
    property: 'check',
    plan: 1,
    keys: [
      { no: 1, status: 'checkIn', label: 'Kirish' },
      { no: 2, status: 'checkOut', label: 'Chiqish' },
    ],
  },
  {
    flag: 'break',
    property: 'break',
    plan: 2,
    keys: [
      { no: 3, status: 'breakOut', label: 'Tushlikka chiqish' },
      { no: 4, status: 'breakIn', label: 'Tushlikdan qaytish' },
    ],
  },
  {
    flag: 'overtime',
    property: 'overtime',
    plan: 3,
    keys: [
      { no: 5, status: 'overtimeIn', label: "Qo'shimcha ishga keldi" },
      { no: 6, status: 'overtimeOut', label: "Qo'shimcha ishdan ketdi" },
    ],
  },
];

const isNotSupported = (error: unknown) =>
  error instanceof IsapiError &&
  error.kind === 'device' &&
  (error.httpStatus === 404 ||
    error.httpStatus === 405 ||
    error.httpStatus === 501 ||
    /not\s*support|invalid\s*url|method\s*not\s*allowed|invalidOperation/i.test(
      `${error.subStatusCode ?? ''} ${error.deviceMessage ?? ''}`,
    ));

const isNotFound = (error: unknown) =>
  error instanceof IsapiError &&
  error.kind === 'device' &&
  /not\s*exist|no\s*exist|not\s*found|no\s*record|noMatch/i.test(
    `${error.subStatusCode ?? ''} ${error.deviceMessage ?? ''}`,
  );

const isAlreadyExists = (error: unknown) => {
  if (!(error instanceof IsapiError) || error.kind !== 'device') return false;
  const text = `${error.subStatusCode ?? ''} ${error.deviceMessage ?? ''}`;
  return /exist/i.test(text) && !/not\s*exist|no\s*exist/i.test(text);
};

const looksLikeImage = (data: Buffer) =>
  (data.length > 3 && data[0] === 0xff && data[1] === 0xd8) ||
  (data.length > 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47);

const truncate = (value: string, max: number) => Array.from(value).slice(0, max).join('');

const str = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text === '' ? null : text;
};

export class IsapiClient {
  private readonly timeoutMs: number;
  private auth: AuthChallenge | null = null;
  private authAt = 0;

  constructor(
    private readonly target: IsapiTarget,
    options: { timeoutMs?: number } = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  // ------------------------------------------------------------------ transport

  async request(method: string, path: string, opts: RequestOptions = {}): Promise<IsapiResponse> {
    const body = opts.body === undefined ? undefined : Buffer.isBuffer(opts.body) ? opts.body : Buffer.from(opts.body);
    let freshRetried = false;
    let staleRetried = false;
    let resetRetried = false;

    for (;;) {
      if (this.auth?.scheme === 'digest' && Date.now() - this.authAt > NONCE_TTL_MS) this.auth = null;
      const sentAuth = this.auth !== null;
      const authorization = this.authorization(method, path);
      const res = await this.send(method, path, body, opts.contentType, opts.timeoutMs ?? this.timeoutMs, authorization);
      if (res.status !== 401) return { status: res.status, headers: res.headers, body: res.body };

      const challenge = pickChallenge(res.authenticate);
      // Challenge'siz 401 — keshlangan nonce eskirgan: keshni tashlab, toza handshake bilan bir marta qayta
      if (!challenge && sentAuth && !resetRetried) {
        resetRetried = true;
        this.auth = null;
        continue;
      }
      const canRetry =
        challenge &&
        (!freshRetried ||
          (challenge.scheme === 'digest' && challenge.stale && !staleRetried));
      if (!canRetry) {
        this.auth = null;
        throw new IsapiError('auth', 'Qurilma login yoki paroli noto‘g‘ri', { httpStatus: 401 });
      }
      if (freshRetried) staleRetried = true;
      freshRetried = true;
      this.auth = challenge;
      this.authAt = Date.now();
    }
  }

  private authorization(method: string, path: string): string | undefined {
    if (!this.auth) return undefined;
    if (this.auth.scheme === 'basic') return basicHeader(this.target.username, this.target.password);
    return digestHeader(this.auth, this.target.username, this.target.password, method, path);
  }

  private send(
    method: string,
    path: string,
    body: Buffer | undefined,
    contentType: string | undefined,
    timeoutMs: number,
    authorization: string | undefined,
  ): Promise<RawResponse> {
    const { ip, useHttps } = this.target;
    const port = this.target.port || (useHttps ? 443 : 80);
    const headers: http.OutgoingHttpHeaders = { Accept: '*/*', Connection: 'close' };
    if (authorization) headers.Authorization = authorization;
    if (body) {
      headers['Content-Type'] = contentType ?? 'application/octet-stream';
      headers['Content-Length'] = body.length;
    }

    return new Promise((resolve, reject) => {
      let timedOut = false;
      const options: https.RequestOptions = { host: ip, port, method, path, headers, agent: false };
      if (useHttps) options.rejectUnauthorized = false;

      const req = (useHttps ? https : http).request(options, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const authenticate: string[] = [];
          for (let i = 0; i < res.rawHeaders.length; i += 2) {
            if (res.rawHeaders[i].toLowerCase() === 'www-authenticate') authenticate.push(res.rawHeaders[i + 1]);
          }
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks), authenticate });
        });
        res.on('error', (error) => reject(this.networkError(error, timedOut)));
      });

      req.setTimeout(timeoutMs, () => {
        timedOut = true;
        req.destroy(new Error('timeout'));
      });
      req.on('error', (error) => reject(this.networkError(error, timedOut)));
      if (body) req.write(body);
      req.end();
    });
  }

  private networkError(error: Error & { code?: string }, timedOut: boolean): IsapiError {
    if (timedOut || error.code === 'ETIMEDOUT') {
      return new IsapiError('timeout', `Qurilma javob bermadi (${this.target.ip})`);
    }
    if (error.code && UNREACHABLE_CODES.has(error.code)) {
      return new IsapiError('unreachable', `Qurilmaga ulanib bo‘lmadi (${this.target.ip}): ${error.code}`);
    }
    return new IsapiError('unreachable', `Qurilmaga ulanib bo‘lmadi (${this.target.ip}): ${error.message}`);
  }

  // ------------------------------------------------------------------ javoblarni tekshirish

  private deviceError(path: string, httpStatus: number, status: ResponseStatusInfo | null): IsapiError {
    const parts = [status?.statusString, status?.subStatusCode, status?.errorMsg].filter(Boolean);
    const detail = parts.length > 0 ? parts.join(' / ') : `HTTP ${httpStatus}`;
    return new IsapiError('device', `Qurilma xatosi (${path}): ${detail}`, {
      httpStatus,
      subStatusCode: status?.subStatusCode ?? undefined,
      deviceMessage: status?.errorMsg ?? status?.statusString ?? undefined,
    });
  }

  private jsonStatus(data: unknown): ResponseStatusInfo | null {
    if (!data || typeof data !== 'object') return null;
    const source = (data as Record<string, any>).ResponseStatus ?? data;
    if (source.statusCode === undefined || source.statusCode === null) return null;
    const code = Number(source.statusCode);
    return {
      statusCode: Number.isFinite(code) ? code : 0,
      statusString: str(source.statusString),
      subStatusCode: str(source.subStatusCode),
      errorMsg: str(source.errorMsg),
    };
  }

  /** So'rov yuborib JSON javobni qaytaradi; ResponseStatus xatolarini IsapiError ga aylantiradi. */
  private async call(method: string, path: string, body?: string | Buffer, contentType?: string): Promise<any> {
    const res = await this.request(method, path, { body, contentType });
    const text = res.body.toString('utf8').trim();

    if (text === '') {
      if (res.status >= 400) throw this.deviceError(path, res.status, null);
      return {};
    }

    if (looksLikeXml(text)) {
      const status = xmlResponseStatus(text);
      if (res.status >= 400 || (status && status.statusCode !== 1)) throw this.deviceError(path, res.status, status);
      return {};
    }

    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      if (res.status >= 400) throw this.deviceError(path, res.status, null);
      throw new IsapiError('parse', `Qurilma javobini o‘qib bo‘lmadi (${path})`, { httpStatus: res.status });
    }
    const status = this.jsonStatus(data);
    if (res.status >= 400 || (status && status.statusCode !== 1)) throw this.deviceError(path, res.status, status);
    return data;
  }

  async json<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    return this.call(method, path, body === undefined ? undefined : JSON.stringify(body), 'application/json');
  }

  private async xml(method: string, path: string, body?: string): Promise<string> {
    const res = await this.request(method, path, {
      body,
      contentType: body === undefined ? undefined : 'application/xml; charset="UTF-8"',
    });
    const text = res.body.toString('utf8');
    const status = looksLikeXml(text) ? xmlResponseStatus(text) : null;
    if (res.status >= 400 || (status && status.statusCode !== 1)) throw this.deviceError(path, res.status, status);
    return text;
  }

  // ------------------------------------------------------------------ qurilma

  async getDeviceInfo(): Promise<DeviceInfo> {
    const xml = await this.xml('GET', '/ISAPI/System/deviceInfo');
    return {
      deviceName: xmlTag(xml, 'deviceName'),
      model: xmlTag(xml, 'model'),
      serialNo: xmlTag(xml, 'serialNumber'),
      mac: xmlTag(xml, 'macAddress'),
      firmware: xmlTag(xml, 'firmwareVersion'),
    };
  }

  async setTime(now: Date = new Date()): Promise<void> {
    const body =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Time version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema">' +
      '<timeMode>manual</timeMode>' +
      `<localTime>${toIsapiTime(now)}</localTime>` +
      '<timeZone>CST-5:00:00</timeZone>' +
      '</Time>';
    await this.xml('PUT', '/ISAPI/System/time', body);
  }

  async configureAttendance(flags: AttendanceFlags): Promise<StepResult[]> {
    const steps: StepResult[] = [];
    const step = async (name: string, path: string, body: unknown) => {
      try {
        await this.json('PUT', path, body);
        steps.push({ name, ok: true, error: null });
      } catch (error) {
        steps.push({ name, ok: false, error: (error as Error).message });
      }
    };
    const modePath = '/ISAPI/AccessControl/Configuration/attendanceMode?format=json';

    await step('attendanceMode:disable', modePath, {
      AttendanceMode: { mode: 'disable', attendanceStatusTime: 20, reqAttendanceStatus: false },
    });
    if (!flags.check && !flags.break && !flags.overtime) return steps;

    await step('attendanceMode:manual', modePath, {
      AttendanceMode: { mode: 'manual', attendanceStatusTime: 20, reqAttendanceStatus: true },
    });

    for (const group of ATTENDANCE_GROUPS) {
      const enable = flags[group.flag];
      for (const key of group.keys) {
        await step(`keyCfg:${key.no}`, `/ISAPI/AccessControl/keyCfg/${key.no}/attendance?format=json`, {
          Attendance: { enable, attendanceStatus: key.status, label: key.label },
        });
      }
      await step(`planTemplate:${group.plan}`, `/ISAPI/AccessControl/Attendance/planTemplate/${group.plan}?format=json`, {
        AttendancePlanTemplate: {
          enable,
          property: group.property,
          templateName: `template${group.plan}`,
          weekPlanNo: group.plan,
        },
      });
      await step(`weekPlan:${group.plan}`, `/ISAPI/AccessControl/Attendance/weekPlan/${group.plan}?format=json`, {
        AttendanceWeekPlan: { enable, WeekPlanCfg: [] },
      });
    }
    return steps;
  }

  async setHttpHost(o: { ip: string; port: number; path: string }): Promise<void> {
    const body =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<HttpHostNotification>' +
      '<id>1</id>' +
      `<url>${escapeXml(o.path)}</url>` +
      '<protocolType>HTTP</protocolType>' +
      '<parameterFormatType>XML</parameterFormatType>' +
      '<addressingFormatType>ipaddress</addressingFormatType>' +
      `<ipAddress>${escapeXml(o.ip)}</ipAddress>` +
      `<portNo>${o.port}</portNo>` +
      '<httpAuthenticationMethod>none</httpAuthenticationMethod>' +
      '</HttpHostNotification>';
    await this.xml('PUT', '/ISAPI/Event/notification/httpHosts/1', body);
  }

  // ------------------------------------------------------------------ xodimlar

  async upsertUser(u: { employeeNo: string; name: string }): Promise<void> {
    const body = {
      UserInfo: {
        employeeNo: String(u.employeeNo),
        name: truncate(u.name.trim(), NAME_MAX_LENGTH),
        userType: 'normal',
        Valid: {
          enable: true,
          beginTime: '2020-01-01T00:00:00',
          endTime: '2037-12-31T23:59:59',
          timeType: 'local',
        },
        doorRight: '1',
        RightPlan: [{ doorNo: 1, planTemplateNo: '1' }],
      },
    };
    try {
      await this.json('POST', '/ISAPI/AccessControl/UserInfo/Record?format=json', body);
    } catch (error) {
      if (!isAlreadyExists(error)) throw error;
      await this.json('PUT', '/ISAPI/AccessControl/UserInfo/Modify?format=json', body);
    }
  }

  async deleteUser(employeeNo: string): Promise<void> {
    const list = [{ employeeNo: String(employeeNo) }];
    try {
      await this.json('PUT', '/ISAPI/AccessControl/UserInfo/Delete?format=json', {
        UserInfoDelCond: { EmployeeNoList: list },
      });
      return;
    } catch (error) {
      if (isNotFound(error)) return;
      if (!isNotSupported(error)) throw error;
    }
    try {
      await this.json('PUT', '/ISAPI/AccessControl/UserInfoDetail/Delete?format=json', {
        UserInfoDetail: { mode: 'byEmployeeNo', EmployeeNoList: list },
      });
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }

  async uploadFace(employeeNo: string, jpeg: Buffer): Promise<void> {
    const { body, contentType } = buildMultipart([
      {
        name: 'FaceDataRecord',
        filename: 'FaceDataRecord',
        contentType: 'application/json',
        data: JSON.stringify({ faceLibType: 'blackFD', FDID: '1', FPID: String(employeeNo) }),
      },
      { name: 'FaceImage', filename: 'face.jpg', contentType: 'image/jpeg', data: jpeg },
    ]);
    try {
      await this.call('PUT', '/ISAPI/Intelligent/FDLib/FDSetUp?format=json', body, contentType);
    } catch (error) {
      if (!isNotSupported(error)) throw error;
      await this.call('POST', '/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json', body, contentType);
    }
  }

  async listUsers(): Promise<DeviceUserInfo[]> {
    const users: DeviceUserInfo[] = [];
    const searchID = randomBytes(6).toString('hex');
    let position = 0;

    for (let page = 0; page < MAX_PAGES; page++) {
      const data = await this.json('POST', '/ISAPI/AccessControl/UserInfo/Search?format=json', {
        UserInfoSearchCond: { searchID, searchResultPosition: position, maxResults: PAGE_SIZE },
      });
      const result = data?.UserInfoSearch ?? {};
      const list: any[] = Array.isArray(result.UserInfo) ? result.UserInfo : [];
      for (const item of list) {
        const employeeNo = str(item.employeeNo);
        if (!employeeNo) continue;
        users.push({ employeeNo, name: str(item.name) ?? '', numOfFace: Number(item.numOfFace) || 0 });
      }
      const count = Number(result.numOfMatches) || list.length;
      if (result.responseStatusStrg !== 'MORE' || count <= 0) break;
      position += count;
    }
    return users;
  }

  async getFace(employeeNo: string): Promise<Buffer | null> {
    let data: any;
    try {
      data = await this.json('POST', '/ISAPI/Intelligent/FDLib/FDSearch?format=json', {
        searchResultPosition: 0,
        maxResults: 1,
        faceLibType: 'blackFD',
        FDID: '1',
        FPID: String(employeeNo),
      });
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    const match = Array.isArray(data?.MatchList) ? data.MatchList[0] : null;
    const url = str(match?.faceURL);
    return url ? this.fetchPicture(url) : null;
  }

  // ------------------------------------------------------------------ hodisalar

  async searchEvents(from: Date, to: Date): Promise<AcsEventInfo[]> {
    const events: AcsEventInfo[] = [];
    const searchID = randomBytes(6).toString('hex');
    const startTime = toIsapiTime(from);
    const endTime = toIsapiTime(to);
    let position = 0;

    for (let page = 0; page < MAX_PAGES; page++) {
      const data = await this.json('POST', '/ISAPI/AccessControl/AcsEvent?format=json', {
        AcsEventCond: {
          searchID,
          searchResultPosition: position,
          maxResults: PAGE_SIZE,
          major: 5,
          minor: 0,
          startTime,
          endTime,
        },
      });
      const result = data?.AcsEvent ?? {};
      const list: any[] = Array.isArray(result.InfoList) ? result.InfoList : [];
      for (const item of list) {
        const employeeNo = str(item.employeeNoString) ?? str(item.employeeNo);
        if (!employeeNo) continue;
        const status = str(item.attendanceStatus);
        events.push({
          serialNo: Number(item.serialNo) || 0,
          time: String(item.time ?? ''),
          employeeNo,
          name: str(item.name),
          major: Number(item.major) || 0,
          minor: Number(item.minor) || 0,
          attendanceStatus: status && status !== 'undefined' ? status : null,
          label: str(item.label),
          pictureURL: str(item.pictureURL),
        });
      }
      const count = Number(result.numOfMatches) || list.length;
      if (result.responseStatusStrg !== 'MORE' || count <= 0) break;
      position += count;
    }
    return events;
  }

  async fetchPicture(url: string): Promise<Buffer | null> {
    try {
      let path = url;
      if (/^https?:\/\//i.test(url)) {
        const parsed = new URL(url);
        path = `${parsed.pathname}${parsed.search}`;
      } else if (!path.startsWith('/')) {
        path = `/${path}`;
      }
      const res = await this.request('GET', path, { timeoutMs: Math.max(this.timeoutMs, 15_000) });
      if (res.status >= 400 || !looksLikeImage(res.body)) return null;
      return res.body;
    } catch {
      return null;
    }
  }
}
