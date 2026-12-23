import { HttpStatus, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource, In, IsNull, Not } from 'typeorm';
import type { AttendanceStatus } from '../common/enums';
import { appError } from '../common/errors';
import { localDate } from '../common/time';
import { AccessEvent } from '../events/access-event.entity';
import { Leave } from '../leaves/leave.entity';
import { nyffClient, NyffError } from '../nyff/nyff.client';
import { classifyStatus, connectionError, keyBranch } from '../nyff/nyff.logic';
import { NyffService } from '../nyff/nyff.service';
import { Payment } from '../payments/payment.entity';
import { Penalty } from '../penalties/penalty.entity';
import { Plan } from '../plans/plan.entity';
import { SETTING, SettingsService } from '../settings/settings.service';
import { Staff } from '../staff/staff.entity';
import {
  indexTerms,
  isEmptyImport,
  parseSavedTerms,
  type HrImportBody,
  type HrStaffRow,
  type HrSyncAnswer,
  type StaffTerms,
} from './central.terms';

const TICK_MS = 10_000;
/** Yuboradigan narsa bo'lmasa ham — shuncha vaqtda bir so'raladi (admin reja yoki ruxsatni o'zgartirgan bo'lishi mumkin). */
const IDLE_MS = 60_000;
/** Markaz bu so'rovni bilmasa (eski versiya), kalit yoki ma'lumotni qabul qilmasa — shuncha kutiladi. */
const SLOW_RETRY_MS = 60_000;
/** Markaz oylik ma'lumotlarini qabul qilmasa — shuncha kutiladi (har daqiqada urinish oylik sahifalarini ochib-yopib turardi). */
const IMPORT_RETRY_MS = 30 * 60_000;
/** Oylik yopilgach, shu paytda boshlanib qolgan saqlash tugashi kutiladi — keyin ma'lumot o'qiladi. */
const SETTLE_MS = 2_000;
/** Bir so'rovdagi o'tishlar (markaz chegarasi). */
const BATCH = 500;

type Connection = { url: string; key: string };
type UnsentEvent = {
  id: number;
  uid: string;
  occurredAt: Date;
  status: AttendanceStatus;
  label: string | null;
};

/**
 * HR davomat NYFF markazida (admin panel, 2026-12-22). NYFF ulangan bo'lsa xodimlar ro'yxati va terminaldan o'tishlar
 * markazga boradi (`POST /api/hr/sync`: yangi o'tish — darhol, aks holda daqiqada bir), javobda — ish rejasi va
 * ruxsatlar (davomatni shu yerda ko'rsatish uchun; oylik summasi kelmaydi). Birinchi ulanishda bu yerda yuritilgan
 * oylik, reja, jarima, ruxsat va to'lovlar markazga bir marta ko'chadi (`POST /api/hr/import`) — keyin ular faqat admin
 * panelda ([closed]). Bu yerdagi jadvallar o'chirilmaydi: NYFF uzilsa dastur yana mustaqil ishlaydi.
 *
 * Internet uzilsa — o'tishlar kutadi (`access_events.nyffSent`), davomat oxirgi olingan reja bilan ko'rsatiladi.
 */
@Injectable()
export class CentralService implements OnApplicationBootstrap {
  private readonly logger = new Logger('HrDavomat');
  private loaded = false;
  private running = false;
  /** almashinuv paytida yangi o'tish keldi — tugagach yana bir aylanish */
  private again = false;

  private revision: string | undefined;
  /** markaz o'tishlarni necha marta yozgan (oxirgi javobdan) — markazdagisi kichik bo'lsa hammasi qayta yuboriladi */
  private seq = 0;
  /** `null` — oylik ma'lumotlari shu yerda (NYFF ulanmagan yoki markaz eski) */
  private terms: Map<string, StaffTerms> | null = null;
  /**
   * Ko'chirish boshlandi: bu yerda kiritilgan yangi to'lov markazga o'tmay qolmasin. Bazada ham turadi — javob kelmasa
   * (markaz qabul qilgan bo'lishi mumkin) yoki dastur qayta ishga tushsa ham yopiq qoladi; markaz javobigacha yoki NYFF
   * uzilguncha.
   */
  private moving = false;
  /** shu aylanishda bir marta ko'chirildi */
  private moved = false;
  /** markaz oylik ma'lumotlarini qabul qilmadi: sababi va qachon yana uriniladi */
  private importError: string | null = null;
  private importRetryAt = 0;

  /** o'tishlar qaysi markaz va filialga yuborilgan — boshqasiga ulansa hammasi qayta yuboriladi */
  private source: string | null = null;
  /** qaysi manzil va kalit bilan gaplashilyapti */
  private connected = '';
  /** markaz qabul qilgan xodimlar ro'yxati */
  private sentHash: string | undefined;
  private syncedAt: Date | null = null;
  private retryAt = 0;
  private lastError: string | null = null;

  constructor(
    private readonly settings: SettingsService,
    private readonly nyff: NyffService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  private get em() {
    return this.dataSource.manager;
  }

  async onApplicationBootstrap(): Promise<void> {
    const values = await this.settings.getMany([
      SETTING.hrCentral,
      SETTING.hrSource,
      SETTING.hrSeq,
      SETTING.hrMoving,
      SETTING.hrSyncedAt,
    ]);
    const saved = parseSavedTerms(values[SETTING.hrCentral]);
    this.revision = saved?.revision;
    this.terms = saved && indexTerms(saved.terms);
    this.source = values[SETTING.hrSource];
    this.seq = Number(values[SETTING.hrSeq] ?? 0);
    this.moving = values[SETTING.hrMoving] !== null;
    const syncedAt = values[SETTING.hrSyncedAt];
    this.syncedAt = syncedAt ? new Date(syncedAt) : null;
    this.loaded = true;
  }

  // ───────────────────────── boshqa modullar uchun ─────────────────────────

  /** Oylik, ish rejasi, jarima, ruxsat va to'lovlar NYFF admin panelida (yoki hozir o'sha yerga ko'chyapti). */
  get closed(): boolean {
    return this.terms !== null || this.moving;
  }

  /** Xodimning markazdagi shartlari (endi qo'shilgani — rejasiz); hali kelmagan — `null`: bu yerdagi jadvallardan. */
  termsOf(uid: string): StaffTerms | null {
    if (!this.terms) return null;
    return this.terms.get(uid) ?? { plan: null, penaltyEnabled: false, leaves: [] };
  }

  assertLocal(): void {
    if (this.closed) {
      throw appError(
        HttpStatus.CONFLICT,
        'HR_CENTRAL',
        "Oylik va davomat sozlamalari NYFF admin panelida — «HR davomat» bo'limi",
      );
    }
  }

  /** Oylik ma'lumotlari ko'chib bo'lmaguncha xodim o'chirilmaydi — to'lovlari ham birga o'chib, markazga bormay qolardi. */
  assertMoved(): void {
    if (this.moving && !this.terms) {
      throw appError(
        HttpStatus.CONFLICT,
        'HR_MOVING',
        "Oylik ma'lumotlari NYFF admin paneliga ko'chyapti — birozdan keyin o'chiring",
      );
    }
  }

  async view() {
    const connected = Boolean(this.nyff.connection);
    return {
      hr: this.closed,
      syncedAt: connected ? this.syncedAt : null,
      pending: connected
        ? await this.em.countBy(AccessEvent, { nyffSent: false, ignored: false, staffId: Not(IsNull()) })
        : 0,
      branchName: connected ? await this.settings.get(SETTING.nyffBranchName) : null,
      importError: connected ? this.importError : null,
    };
  }

  /** Yangi o'tish keldi — kutmasdan yuboriladi. Hech qachon xato tashlamaydi. */
  poke(): void {
    this.again = true;
    void this.run();
  }

  // ───────────────────────── almashinuv ─────────────────────────

  @Interval(TICK_MS)
  async run(): Promise<void> {
    const connection = this.nyff.connection;
    if (this.running || connection === undefined || !this.loaded) return;
    this.running = true;
    try {
      if (!connection) {
        this.reset('');
        if (this.closed) await this.apply(null);
        return;
      }
      await this.enter(connection);
      if (Date.now() < this.retryAt) return;
      this.moved = false;
      do {
        this.again = false;
        while (await this.exchange(connection));
      } while (this.again);
      if (this.lastError) this.logger.log('Markaz bilan aloqa tiklandi');
      this.lastError = null;
    } catch (error) {
      this.failed(error as Error);
    } finally {
      this.running = false;
    }
  }

  /** Ulanish tekshiruvi: boshqa filial — hammasi boshidan; faqat server manzili boshqa — o'tishlar qayta yuboriladi. */
  private async enter({ url, key }: Connection): Promise<void> {
    if (this.connected !== `${url} ${key}`) this.reset(`${url} ${key}`);
    const branch = keyBranch(key);
    const source = `${url} ${branch}`;
    if (this.source === source) return;
    if (this.closed && !this.source?.endsWith(` ${branch}`)) await this.apply(null);
    await this.resend();
    await this.saveSeq(0);
    await this.settings.set(SETTING.hrSource, source);
    this.source = source;
  }

  /** Bitta so'rov-javob. `true` — yana yuboradigan narsa bor. */
  private async exchange(connection: Connection): Promise<boolean> {
    const { url, key } = connection;
    const staff = await this.staffRows();
    const staffHash = createHash('sha256').update(JSON.stringify(staff)).digest('hex');
    const withStaff = staffHash !== this.sentHash;
    const events = await this.unsent();
    const idle = !withStaff && events.length === 0 && (this.terms !== null || Date.now() < this.importRetryAt);
    if (idle && this.syncedAt && Math.abs(Date.now() - this.syncedAt.getTime()) < IDLE_MS) return false;

    const answer = await nyffClient.hrSync(url, key, {
      staffHash,
      ...(withStaff && { staff }),
      events: events.map(({ uid, occurredAt, status, label }) => ({
        uid,
        occurredAt: occurredAt.toISOString(),
        status,
        label,
      })),
      seq: this.seq,
      revision: this.revision,
    });
    if (!this.current(connection)) return false;

    const unknown = new Set(answer.unknown);
    const saved = events.filter((event) => !unknown.has(event.uid));
    if (answer.needEvents) {
      this.logger.warn("Markazda oldingi o'tishlar yo'q — hammasi qayta yuboriladi");
      await this.resend();
    }
    await this.markSent(saved);
    await this.saveSeq(answer.seq);
    this.sentHash = answer.needStaff || unknown.size > 0 ? undefined : staffHash;
    this.syncedAt = new Date();
    await this.settings.set(SETTING.hrSyncedAt, this.syncedAt.toISOString());

    const more =
      answer.needEvents ||
      (saved.length > 0 && events.length === BATCH) ||
      (this.sentHash === undefined && !withStaff);
    if (answer.needImport) {
      // yaqinda rad etilgan — oylik shu yerda qoladi, o'tishlar boraveradi
      if (Date.now() < this.importRetryAt) return more;
      if (await this.moveOut(connection)) return true;
      if (!this.current(connection)) return false;
    }
    await this.applyAnswer(answer);
    return more;
  }

  /** So'rov paytida NYFF sozlamasi almashmaganmi. */
  private current({ url, key }: Connection): boolean {
    const now = this.nyff.connection;
    return now?.url === url && now.key === key;
  }

  private async staffRows(): Promise<HrStaffRow[]> {
    const staff = await this.em.find(Staff, { order: { id: 'ASC' } });
    return staff.map(
      ({ uid, employeeNo, firstName, lastName, middleName, status, dismissedAt, createdAt }) => ({
        uid,
        employeeNo,
        firstName,
        lastName,
        middleName,
        status,
        dismissedAt,
        addedAt: localDate(createdAt),
      }),
    );
  }

  /**
   * Yuborilmagan o'tishlar — yangisi birinchi: eski tarix ko'p bo'lsa ham bugungi kun admin panelda darhol ko'rinadi.
   * Hisobga olinmagani (`ignored` — tugma bosilmagan) umuman yuborilmaydi: admin paneldagi hisob ham shusiz.
   */
  private unsent(): Promise<UnsentEvent[]> {
    return this.em
      .createQueryBuilder(AccessEvent, 'e')
      .innerJoin('e.staff', 's')
      .select([
        'e.id AS id',
        's.uid AS uid',
        'e."occurredAt" AS "occurredAt"',
        'e.status AS status',
        'e.label AS label',
      ])
      .where('e."nyffSent" = false')
      .andWhere('e.ignored = false')
      .orderBy('e."occurredAt"', 'DESC')
      .limit(BATCH)
      .getRawMany<UnsentEvent>();
  }

  /** Belgilash — faqat yuborilgan holati bilan: shu orada qayta aniqlangan (tugmasiz) o'tish yana yuboriladi. */
  private async markSent(events: UnsentEvent[]): Promise<void> {
    const byStatus = new Map<AttendanceStatus, number[]>();
    for (const { id, status } of events) byStatus.set(status, [...(byStatus.get(status) ?? []), id]);
    for (const [status, ids] of byStatus)
      await this.em.update(AccessEvent, { id: In(ids), status }, { nyffSent: true });
  }

  /** Hamma o'tish yuborilmagan deb belgilanadi (markaz takrorni o'zi tashlaydi). */
  private async resend(): Promise<void> {
    await this.em.update(AccessEvent, { nyffSent: true }, { nyffSent: false });
  }

  private async saveSeq(seq: number): Promise<void> {
    if (this.seq === seq) return;
    await this.settings.set(SETTING.hrSeq, String(seq));
    this.seq = seq;
  }

  private async applyAnswer({ revision, terms }: HrSyncAnswer): Promise<void> {
    if (!terms) return;
    if (!this.terms) this.logger.log('Oylik va davomat sozlamalari endi NYFF admin panelida («HR davomat»)');
    await this.apply({ revision, terms });
  }

  private async apply(saved: ReturnType<typeof parseSavedTerms>): Promise<void> {
    await this.settings.set(SETTING.hrCentral, saved && JSON.stringify(saved));
    this.revision = saved?.revision;
    this.terms = saved && indexTerms(saved.terms);
    await this.setMoving(false);
  }

  private async setMoving(moving: boolean): Promise<void> {
    if (this.moving === moving) return;
    // yopish — darhol, ochish — bazaga yozilgach
    if (moving) this.moving = true;
    await this.settings.set(SETTING.hrMoving, moving ? '1' : null);
    this.moving = moving;
  }

  /**
   * Bu yerda yuritilgan oylik ma'lumotlarini markazga ko'chirish. Markaz ikkinchi marta qabul qilmaydi. `false` —
   * ko'chiradigan narsa yo'q. Avval shu yerdagi sahifalar yopiladi, keyin ma'lumot o'qiladi.
   */
  private async moveOut({ url, key }: Connection): Promise<boolean> {
    if (this.moved) throw new Error("ko'chirish tasdiqlanmadi");
    if (!this.closed) {
      await this.setMoving(true);
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    }
    const body = await this.localData();
    if (isEmptyImport(body)) return false;
    this.moved = true;
    try {
      await nyffClient.hrImport(url, key, body);
    } catch (error) {
      // aniq rad etildi — bu yerda davom etiladi; javob kelmagan bo'lsa markaz qabul qilgan bo'lishi mumkin
      if (error instanceof NyffError && isRefused(error.status)) {
        this.importError = connectionError(error.status, error.code);
        this.importRetryAt = Date.now() + IMPORT_RETRY_MS;
        if (!this.terms) await this.setMoving(false);
      }
      throw error;
    }
    this.importError = null;
    this.logger.log(
      `Markazga ko'chirildi: ${body.terms.length} xodim, ${body.plans.length} reja, ${body.leaves.length} ruxsat, ${body.payments.length} to'lov`,
    );
    return true;
  }

  private async localData(): Promise<HrImportBody> {
    const [staff, people, plans, penalties, leaves, payments] = await Promise.all([
      this.staffRows(),
      this.em.find(Staff, { order: { id: 'ASC' } }),
      this.em.find(Plan, { order: { id: 'ASC' } }),
      this.em.find(Penalty, { order: { id: 'ASC' } }),
      this.em.find(Leave, { order: { id: 'ASC' } }),
      this.em.find(Payment, { order: { id: 'ASC' } }),
    ]);
    const uidOf = new Map(people.map((person) => [person.id, person.uid]));
    return {
      staff,
      plans: plans.map(({ id, createdAt: _created, updatedAt: _updated, workDays, ...plan }) => ({
        ...plan,
        ref: id,
        workDays: [...new Set(workDays)],
      })),
      penalties: penalties.map(({ payType, thresholdMinutes, amount, kind }) => ({
        payType,
        thresholdMinutes,
        amount,
        kind,
      })),
      terms: people.map(({ uid, salary, overtimeRate, overtimeType, planId, penaltyEnabled }) => ({
        uid,
        salary,
        overtimeRate,
        overtimeType,
        planRef: planId,
        penaltyEnabled,
      })),
      leaves: leaves.map(({ staffId, type, dateFrom, dateTo, date, timeFrom, timeTo, comment, createdAt }) => ({
        uid: uidOf.get(staffId) as string,
        type,
        dateFrom,
        dateTo,
        date,
        timeFrom,
        timeTo,
        comment,
        createdAt: createdAt.toISOString(),
      })),
      payments: payments.map(
        ({ staffId, type, amount, method, comment, date, time, salarySnapshot, createdAt }) => ({
          uid: uidOf.get(staffId) as string,
          type,
          amount,
          method,
          comment,
          date,
          // eski yozuvlarda soat tekshirilmagan
          time: /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time) ? time : '00:00:00',
          salarySnapshot,
          createdAt: createdAt.toISOString(),
        }),
      ),
    };
  }

  private reset(connected: string): void {
    this.connected = connected;
    this.sentHash = undefined;
    this.importError = null;
    this.importRetryAt = 0;
    this.retryAt = 0;
    this.lastError = null;
  }

  private failed(error: Error): void {
    const code = error instanceof NyffError ? connectionError(error.status, error.code) : error.message;
    if (code !== this.lastError) this.logger.warn(`Markaz bilan almashinuv: ${code}`);
    this.lastError = code;
    // markaz eski (404), kalit yangilangan (401) yoki ma'lumotni qabul qilmadi (400) — tez-tez so'rash befoyda
    const slow =
      error instanceof NyffError &&
      (error.status === 404 || ['unauthorized', 'rejected'].includes(classifyStatus(error.status)));
    if (slow) this.retryAt = Date.now() + SLOW_RETRY_MS;
  }
}

/** Markaz so'rovni aniq qabul qilmadi (4xx); 408 / 429 va server xatolari — noma'lum yoki vaqtincha. */
const isRefused = (status: number): boolean =>
  status >= 400 && status < 500 && status !== 408 && status !== 429;
