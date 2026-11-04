import * as http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { IsapiClient, IsapiError, toIsapiTime } from './index';
import { pickChallenge } from './digest';

const USER = 'admin';
const PASS = 'Secret123';
const REALM = 'DS-K1T343';

const md5 = (value: string) => createHash('md5').update(value).digest('hex');

interface Seen {
  method: string;
  url: string;
  auth: string | undefined;
  contentType: string | undefined;
  body: Buffer;
}

/** Digest talab qiladigan soxta terminal. */
class MockDevice {
  server!: http.Server;
  port = 0;
  seen: Seen[] = [];
  nonces = new Set<string>();
  existing = new Set<string>(['7']);
  oldDeleteApi = true;
  totalEvents = 65;
  /** Real DS-K1T343: eskirgan nonce'ga `WWW-Authenticate` siz 401 qaytaradi. */
  silentStale = false;

  async start() {
    this.server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => this.handle(req, res, Buffer.concat(chunks)));
    });
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.port = (this.server.address() as AddressInfo).port;
  }

  stop() {
    return new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private challenge(res: http.ServerResponse) {
    const nonce = randomBytes(8).toString('hex');
    this.nonces.add(nonce);
    res.setHeader('WWW-Authenticate', [
      `Digest qop="auth", realm="${REALM}", nonce="${nonce}", stale="FALSE", opaque="abc"`,
      `Basic realm="${REALM}"`,
    ]);
    res.statusCode = 401;
    res.end();
  }

  private authorized(req: http.IncomingMessage): boolean {
    const header = req.headers.authorization;
    if (!header?.startsWith('Digest ')) return false;
    const params: Record<string, string> = {};
    for (const match of header.slice(7).matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g)) {
      params[match[1]] = match[2] ?? match[3];
    }
    if (!this.nonces.has(params.nonce) || params.uri !== req.url || params.opaque !== 'abc') return false;
    const ha1 = md5(`${USER}:${REALM}:${PASS}`);
    const ha2 = md5(`${req.method}:${params.uri}`);
    const expected = md5(`${ha1}:${params.nonce}:${params.nc}:${params.cnonce}:${params.qop}:${ha2}`);
    return params.username === USER && params.response === expected;
  }

  private json(res: http.ServerResponse, data: unknown, status = 200) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
  }

  private ok(res: http.ServerResponse) {
    this.json(res, { statusCode: 1, statusString: 'OK', subStatusCode: 'ok' });
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse, body: Buffer) {
    this.seen.push({
      method: req.method ?? '',
      url: req.url ?? '',
      auth: req.headers.authorization,
      contentType: req.headers['content-type'],
      body,
    });
    if (!this.authorized(req)) {
      if (this.silentStale && req.headers.authorization) {
        res.statusCode = 401;
        return res.end();
      }
      return this.challenge(res);
    }

    const path = (req.url ?? '').split('?')[0];
    const payload = () => JSON.parse(body.toString('utf8'));

    switch (`${req.method} ${path}`) {
      case 'GET /ISAPI/System/deviceInfo':
        res.setHeader('Content-Type', 'application/xml');
        return res.end(
          '<?xml version="1.0" encoding="UTF-8"?><DeviceInfo version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema">' +
            '<deviceName>Kirish eshigi</deviceName><model>DS-K1T343EFWX</model>' +
            '<serialNumber>DS-K1T343EFWX20230101V010200ENJ12345678</serialNumber>' +
            '<macAddress>a4:d5:c2:00:11:22</macAddress><firmwareVersion>V3.2.30</firmwareVersion></DeviceInfo>',
        );
      case 'PUT /ISAPI/System/time':
        res.setHeader('Content-Type', 'application/xml');
        return res.end('<ResponseStatus><statusCode>1</statusCode><statusString>OK</statusString></ResponseStatus>');
      case 'PUT /ISAPI/test/xml-error':
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/xml');
        return res.end(
          '<ResponseStatus><statusCode>4</statusCode><statusString>Invalid Operation</statusString>' +
            '<subStatusCode>notSupport</subStatusCode></ResponseStatus>',
        );
      case 'PUT /ISAPI/test/json-error':
        return this.json(res, {
          statusCode: 6,
          statusString: 'Invalid Content',
          subStatusCode: 'badParameters',
          errorMsg: 'name',
        });
      case 'POST /ISAPI/AccessControl/UserInfo/Record': {
        const no = payload().UserInfo.employeeNo;
        if (this.existing.has(no)) {
          return this.json(res, {
            statusCode: 6,
            statusString: 'Invalid Content',
            subStatusCode: 'employeeNoAlreadyExist',
          });
        }
        this.existing.add(no);
        return this.ok(res);
      }
      case 'PUT /ISAPI/AccessControl/UserInfo/Modify':
        return this.ok(res);
      case 'PUT /ISAPI/AccessControl/UserInfo/Delete':
        if (this.oldDeleteApi) {
          res.statusCode = 404;
          return res.end();
        }
        return this.ok(res);
      case 'PUT /ISAPI/AccessControl/UserInfoDetail/Delete':
        return this.ok(res);
      case 'PUT /ISAPI/Intelligent/FDLib/FDSetUp':
        return this.ok(res);
      case 'POST /ISAPI/AccessControl/UserInfo/Search': {
        const cond = payload().UserInfoSearchCond;
        const all = Array.from({ length: 35 }, (_, i) => ({ employeeNo: String(i + 1), name: `User ${i + 1}`, numOfFace: i % 2 }));
        const slice = all.slice(cond.searchResultPosition, cond.searchResultPosition + cond.maxResults);
        const end = cond.searchResultPosition + slice.length;
        return this.json(res, {
          UserInfoSearch: {
            searchID: cond.searchID,
            responseStatusStrg: end < all.length ? 'MORE' : 'OK',
            numOfMatches: slice.length,
            totalMatches: all.length,
            UserInfo: slice,
          },
        });
      }
      case 'POST /ISAPI/AccessControl/AcsEvent': {
        const cond = payload().AcsEventCond;
        const all = Array.from({ length: this.totalEvents }, (_, i) => ({
          major: 5,
          minor: i === 3 ? 21 : 75,
          time: `2026-10-20T08:${String(i % 60).padStart(2, '0')}:00+05:00`,
          serialNo: 1000 + i,
          ...(i === 3 ? {} : { employeeNoString: String((i % 4) + 1), name: 'Ali Valiyev' }),
          attendanceStatus: i === 1 ? 'undefined' : 'checkIn',
          label: i === 1 ? '' : 'Kirish',
          pictureURL: `http://10.0.0.5/LOCALS/pic/acsLinkCap/${i}.jpg@WEB000000000001`,
        }));
        const slice = all.slice(cond.searchResultPosition, cond.searchResultPosition + cond.maxResults);
        const end = cond.searchResultPosition + slice.length;
        return this.json(res, {
          AcsEvent: {
            searchID: cond.searchID,
            totalMatches: all.length,
            responseStatusStrg: end < all.length ? 'MORE' : 'OK',
            numOfMatches: slice.length,
            InfoList: slice,
          },
        });
      }
      case 'GET /LOCALS/pic/acsLinkCap/5.jpg@WEB000000000001':
        res.setHeader('Content-Type', 'image/jpeg');
        return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
      default:
        res.statusCode = 404;
        return res.end();
    }
  }
}

describe('IsapiClient', () => {
  const device = new MockDevice();
  const client = () => new IsapiClient({ ip: '127.0.0.1', port: device.port, useHttps: false, username: USER, password: PASS });

  beforeAll(() => device.start());
  afterAll(() => device.stop());
  beforeEach(() => {
    device.seen = [];
  });

  it('digest bilan ulanadi va keyingi so‘rovlarda challenge ni qayta ishlatadi', async () => {
    const c = client();
    const info = await c.getDeviceInfo();
    expect(info).toEqual({
      deviceName: 'Kirish eshigi',
      model: 'DS-K1T343EFWX',
      serialNo: 'DS-K1T343EFWX20230101V010200ENJ12345678',
      mac: 'a4:d5:c2:00:11:22',
      firmware: 'V3.2.30',
    });
    expect(device.seen).toHaveLength(2);
    expect(device.seen[0].auth).toBeUndefined();
    expect(device.seen[1].auth).toMatch(/^Digest /);

    await c.getDeviceInfo();
    expect(device.seen).toHaveLength(3);
    expect(device.seen[2].auth).toMatch(/nc=00000002/);
  });

  it('eskirgan nonce rad etilsa yangi challenge bilan bir marta qayta urinadi', async () => {
    const c = client();
    await c.getDeviceInfo();
    device.nonces.clear();
    device.seen = [];
    await c.getDeviceInfo();
    expect(device.seen).toHaveLength(2);
    expect(device.seen[1].auth).toMatch(/nc=00000001/);
  });

  it('eskirgan nonce ga challenge siz 401 (real DS-K1T343) — keshni tashlab qayta ulanadi', async () => {
    const c = client();
    await c.getDeviceInfo();
    device.nonces.clear();
    device.silentStale = true;
    device.seen = [];
    try {
      await expect(c.getDeviceInfo()).resolves.toMatchObject({ model: 'DS-K1T343EFWX' });
      expect(device.seen.map((s) => (s.auth ? 'digest' : 'none'))).toEqual(['digest', 'none', 'digest']);
      expect(device.seen[2].auth).toMatch(/nc=00000001/);
    } finally {
      device.silentStale = false;
    }
  });

  it('25 soniyadan eski nonce bilan oldindan urinmaydi (noto‘g‘ri login hisoblanmasin)', async () => {
    const c = client();
    const now = jest.spyOn(Date, 'now');
    try {
      now.mockReturnValue(1_000_000);
      await c.getDeviceInfo();
      device.seen = [];
      now.mockReturnValue(1_000_000 + 30_000);
      await c.getDeviceInfo();
      expect(device.seen.map((s) => (s.auth ? 'digest' : 'none'))).toEqual(['none', 'digest']);
    } finally {
      now.mockRestore();
    }
  });

  it('noto‘g‘ri parol (challenge siz 401 ham) — auth xatosi, bitta noto‘g‘ri urinish', async () => {
    device.silentStale = true;
    try {
      const c = new IsapiClient({ ip: '127.0.0.1', port: device.port, useHttps: false, username: USER, password: 'wrong' });
      await expect(c.getDeviceInfo()).rejects.toMatchObject({ kind: 'auth', httpStatus: 401 });
      expect(device.seen.filter((s) => s.auth)).toHaveLength(1);
    } finally {
      device.silentStale = false;
    }
  });

  it('noto‘g‘ri parol — auth xatosi, ortiqcha urinishsiz', async () => {
    const c = new IsapiClient({ ip: '127.0.0.1', port: device.port, useHttps: false, username: USER, password: 'wrong' });
    await expect(c.getDeviceInfo()).rejects.toMatchObject({ kind: 'auth', httpStatus: 401 });
    expect(device.seen).toHaveLength(2);
  });

  it('yopiq port — unreachable', async () => {
    const closed = http.createServer();
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const port = (closed.address() as AddressInfo).port;
    await new Promise<void>((resolve) => closed.close(() => resolve()));

    const c = new IsapiClient({ ip: '127.0.0.1', port, useHttps: false, username: USER, password: PASS });
    await expect(c.getDeviceInfo()).rejects.toMatchObject({ kind: 'unreachable' });
  });

  it('ResponseStatus xatolarini IsapiError ga aylantiradi (JSON va XML)', async () => {
    const c = client();
    const jsonError = await c.json('PUT', '/ISAPI/test/json-error', {}).catch((e: unknown) => e);
    expect(jsonError).toBeInstanceOf(IsapiError);
    expect(jsonError).toMatchObject({ kind: 'device', httpStatus: 200, subStatusCode: 'badParameters', deviceMessage: 'name' });

    const xmlError = await c.json('PUT', '/ISAPI/test/xml-error', {}).catch((e: unknown) => e);
    expect(xmlError).toMatchObject({ kind: 'device', httpStatus: 400, subStatusCode: 'notSupport' });
  });

  it('setTime XML yuboradi', async () => {
    await client().setTime(new Date('2026-10-21T03:04:05Z'));
    const put = device.seen.find((s) => s.method === 'PUT' && s.url === '/ISAPI/System/time' && s.auth);
    expect(put?.body.toString()).toContain('<localTime>2026-10-21T08:04:05+05:00</localTime>');
    expect(put?.body.toString()).toContain('<timeZone>CST-5:00:00</timeZone>');
  });

  it('mavjud xodimda Record → Modify ga o‘tadi', async () => {
    const c = client();
    await c.upsertUser({ employeeNo: '7', name: 'Ali Valiyev Karimovich Juda Uzun Ism Familiya' });
    const authed = device.seen.filter((s) => s.auth);
    expect(authed.map((s) => `${s.method} ${s.url}`)).toEqual([
      'POST /ISAPI/AccessControl/UserInfo/Record?format=json',
      'PUT /ISAPI/AccessControl/UserInfo/Modify?format=json',
    ]);
    const sent = JSON.parse(authed[1].body.toString()).UserInfo;
    expect(Array.from(sent.name as string).length).toBeLessThanOrEqual(32);
    expect(sent).toMatchObject({ employeeNo: '7', userType: 'normal', doorRight: '1' });

    device.seen = [];
    await c.upsertUser({ employeeNo: '99', name: 'Yangi' });
    expect(device.seen.filter((s) => s.url.includes('Modify'))).toHaveLength(0);
  });

  it('deleteUser eski API bo‘lmasa UserInfoDetail/Delete ga o‘tadi', async () => {
    await client().deleteUser('5');
    const authed = device.seen.filter((s) => s.auth);
    expect(authed.map((s) => s.url)).toEqual([
      '/ISAPI/AccessControl/UserInfo/Delete?format=json',
      '/ISAPI/AccessControl/UserInfoDetail/Delete?format=json',
    ]);
    expect(JSON.parse(authed[1].body.toString())).toEqual({
      UserInfoDetail: { mode: 'byEmployeeNo', EmployeeNoList: [{ employeeNo: '5' }] },
    });
  });

  it('uploadFace multipart: FaceDataRecord (JSON) + FaceImage (JPEG)', async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 9, 9, 9, 0xff, 0xd9]);
    await client().uploadFace('12', jpeg);
    const put = device.seen.find((s) => s.auth && s.url === '/ISAPI/Intelligent/FDLib/FDSetUp?format=json');
    expect(put?.method).toBe('PUT');
    const boundary = /boundary=(.+)$/.exec(put?.contentType ?? '')?.[1];
    expect(put?.contentType).toMatch(/^multipart\/form-data; boundary=/);

    const raw = put!.body.toString('latin1');
    const parts = raw.split(`--${boundary}`).filter((p) => p.trim() && p.trim() !== '--');
    expect(parts).toHaveLength(2);
    expect(parts[0]).toContain('name="FaceDataRecord"');
    expect(parts[0]).toContain('Content-Type: application/json');
    expect(parts[0]).toContain('{"faceLibType":"blackFD","FDID":"1","FPID":"12"}');
    expect(parts[1]).toContain('name="FaceImage"');
    expect(parts[1]).toContain('Content-Type: image/jpeg');
    expect(put!.body.includes(jpeg)).toBe(true);
  });

  it('listUsers sahifalab oladi', async () => {
    const users = await client().listUsers();
    expect(users).toHaveLength(35);
    expect(users[34]).toEqual({ employeeNo: '35', name: 'User 35', numOfFace: 0 });
  });

  it('searchEvents sahifalab oladi, xodimsiz hodisani tashlaydi', async () => {
    const events = await client().searchEvents(new Date('2026-10-20T00:00:00+05:00'), new Date('2026-10-21T00:00:00+05:00'));
    expect(events).toHaveLength(64);
    const calls = device.seen.filter((s) => s.auth && s.url.startsWith('/ISAPI/AccessControl/AcsEvent'));
    expect(calls.map((s) => JSON.parse(s.body.toString()).AcsEventCond.searchResultPosition)).toEqual([0, 30, 60]);
    const cond = JSON.parse(calls[0].body.toString()).AcsEventCond;
    expect(cond).toMatchObject({ major: 5, minor: 0, startTime: '2026-10-20T00:00:00+05:00', endTime: '2026-10-21T00:00:00+05:00' });

    expect(events[1]).toMatchObject({ serialNo: 1001, attendanceStatus: null, label: null });
    expect(events[0]).toMatchObject({ serialNo: 1000, employeeNo: '1', attendanceStatus: 'checkIn', label: 'Kirish', minor: 75 });
  });

  it('fetchPicture absolyut URL yo‘lini shu qurilmadan oladi', async () => {
    const c = client();
    const pic = await c.fetchPicture('http://10.0.0.5/LOCALS/pic/acsLinkCap/5.jpg@WEB000000000001');
    expect(pic?.[0]).toBe(0xff);
    expect(await c.fetchPicture('/LOCALS/pic/none.jpg')).toBeNull();
  });

  it('configureAttendance — hammasi o‘chiq bo‘lsa faqat disable', async () => {
    const steps = await client().configureAttendance({ check: false, break: false, overtime: false });
    expect(steps.map((s) => s.name)).toEqual(['attendanceMode:disable']);
    expect(steps[0].ok).toBe(false); // mock da bu endpoint yo'q — xato yoziladi, lekin tashlanmaydi
  });

  it('configureAttendance — har bir qadam alohida natija', async () => {
    const steps = await client().configureAttendance({ check: true, break: false, overtime: true });
    expect(steps).toHaveLength(2 + 3 * 4);
    expect(steps.map((s) => s.name)).toContain('keyCfg:6');
    const keyBodies = device.seen
      .filter((s) => s.auth && /keyCfg\/(3|5)\//.test(s.url))
      .map((s) => JSON.parse(s.body.toString()).Attendance);
    expect(keyBodies).toEqual([
      { enable: false, attendanceStatus: 'breakOut', label: 'Tushlikka chiqish' },
      { enable: true, attendanceStatus: 'overtimeIn', label: "Qo'shimcha ishga keldi" },
    ]);
  });
});

describe('toIsapiTime', () => {
  it('Toshkent vaqtiga o‘giradi', () => {
    expect(toIsapiTime(new Date('2026-01-01T03:04:05Z'))).toBe('2026-01-01T08:04:05+05:00');
    expect(toIsapiTime(new Date('2026-12-31T21:00:00Z'))).toBe('2027-01-01T02:00:00+05:00');
  });
});

describe('pickChallenge', () => {
  it('Digest ni Basic dan afzal ko‘radi, stale ni o‘qiydi', () => {
    const challenge = pickChallenge([
      'Basic realm="x"',
      'Digest realm="r", qop="auth,auth-int", nonce="n1", stale=TRUE, algorithm=MD5',
    ]);
    expect(challenge).toMatchObject({ scheme: 'digest', realm: 'r', nonce: 'n1', qop: 'auth', stale: true, opaque: null });
    expect(pickChallenge(['Basic realm="x"'])).toEqual({ scheme: 'basic' });
    expect(pickChallenge([])).toBeNull();
  });
});
