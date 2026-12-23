import { HttpStatus, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, Not, Raw, Repository } from 'typeorm';
import { appError } from '../common/errors';
import { SETTING, SettingsService } from '../settings/settings.service';
import { nyffClient, NyffError } from './nyff.client';
import {
  classifyStatus,
  connectionError,
  isForwardable,
  keyBranch,
  keyHint,
  normalizeUrl,
  NYFF_BATCH_SIZE,
  NYFF_KEY_PATTERN,
  NYFF_MAX_AGE_MS,
  NYFF_PING_MS,
  NYFF_TICK_MS,
  NYFF_UNAUTHORIZED_RETRY_MS,
  retryDelay,
  type NyffEventPayload,
  type NyffStatus,
} from './nyff.logic';
import { NyffOutbox } from './nyff-outbox.entity';

/** Sozlamalar sahifasi uchun holat. Kalitning o'zi qaytarilmaydi — faqat `keyHint`. */
export interface NyffView {
  url: string | null;
  keyHint: string | null;
  configured: boolean;
  /** kalit tekshirilganda markaz aytgan filial nomi (markaz javob bermay "baribir saqlangan" bo'lsa — `null`) */
  branchName: string | null;
  /** navbatda, markazga hali yetib bormagan hodisalar */
  queue: number;
  lastSentAt: string | null;
  /** markaz oxirgi marta javob bergan vaqt — ping (har 5 daqiqada) yoki hodisa yuborish */
  lastSeenAt: string | null;
  /** oxirgi xato: `network` — internet / markaz yo'q, `unauthorized` — kalit qabul qilinmadi, boshqasi — markaz kodi */
  lastError: string | null;
}

/** Navbatga qo'yiladigan hodisa (`EventsService.ingest` dan). */
export interface NyffSourceEvent {
  employeeNo: string;
  occurredAt: Date;
  rawStatus: string | null;
  device: string;
}

/**
 * NYFF markazi bilan bog'lanish (ixtiyoriy): terminalda Kirish / Chiqish bosib o'tilgan hodisalar markazga
 * yuboriladi — NYFF kassir smenasini shunga qarab ochadi / yopadi. Sozlanmagan bo'lsa hech narsa yuborilmaydi, HR
 * avvalgidek ishlaydi.
 *
 * Navbat bazada (`nyff_outbox`): hodisa kelishi bilan darhol, aks holda har 10 s da muddati kelganlari, eskisi birinchi,
 * 200 tadan. Markaz qabul qilsa — o'chadi; tarmoq / server xatosi — 10 s → 5 daqiqagacha kutib qayta; kalit qabul
 * qilinmasa — 5 daqiqadan keyin (sozlama o'zgarsa — darhol); markaz to'plamni rad etsa (400) — o'chadi (navbat tiqilib
 * qolmasin). 24 soatdan eski hodisa yuborilmay o'chadi.
 *
 * "Tirikman" (`ping`) — ishga tushganda va har 5 daqiqada, hodisa bo'lmasa ham: markaz admin panelida HR oxirgi marta
 * qachon bog'langani ko'rinadi; natijasi holatga (`lastSeenAt`, `lastError`, filial nomi) yoziladi, aloqa tiklansa
 * kutib turgan navbat darhol yuboriladi.
 */
@Injectable()
export class NyffService implements OnApplicationBootstrap {
  private readonly logger = new Logger('NYFF');
  private url: string | null = null;
  private key: string | null = null;
  private draining = false;
  /** yuborish paytida yangi hodisa keldi — tugagach yana bir aylanish */
  private again = false;
  private lastError: string | null = null;
  private loaded = false;

  constructor(
    private readonly settings: SettingsService,
    @InjectRepository(NyffOutbox) private readonly outbox: Repository<NyffOutbox>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const values = await this.settings.getMany([SETTING.nyffUrl, SETTING.nyffKey]);
    this.url = values[SETTING.nyffUrl];
    this.key = values[SETTING.nyffKey];
    this.loaded = true;
    if (!this.configured) return;
    const failed = await this.outbox.findOne({ where: { lastError: Not(IsNull()) }, order: { id: 'DESC' } });
    this.lastError = failed?.lastError ?? null;
    void this.drain();
    void this.heartbeat();
  }

  get configured(): boolean {
    return Boolean(this.url && this.key);
  }

  /**
   * Markaz manzili va kaliti (umumiy HR boti ham shu bilan so'raydi); sozlanmagan — `null`, sozlamalar bazadan hali
   * o'qilmagan (dastur endi ishga tushyapti) — `undefined`.
   */
  get connection(): { url: string; key: string } | null | undefined {
    if (!this.loaded) return undefined;
    return this.url && this.key ? { url: this.url, key: this.key } : null;
  }

  // ───────────────────────── sozlamalar sahifasi ─────────────────────────

  async view(): Promise<NyffView> {
    const values = await this.settings.getMany([SETTING.nyffBranchName, SETTING.nyffLastSentAt, SETTING.nyffLastSeenAt]);
    return {
      url: this.url,
      keyHint: keyHint(this.key),
      configured: this.configured,
      branchName: this.configured ? values[SETTING.nyffBranchName] : null,
      queue: await this.outbox.count(),
      lastSentAt: this.configured ? values[SETTING.nyffLastSentAt] : null,
      lastSeenAt: this.configured ? values[SETTING.nyffLastSeenAt] : null,
      lastError: this.configured ? this.lastError : null,
    };
  }

  /**
   * Manzil va kalitni saqlash: shakl → markazga `ping`. Kalit qabul qilinmasa — xato; markaz javob bermasa — [force]
   * bo'lmasa xato (internet yo'q paytda o'rnatilayotgan bo'lishi mumkin — `force` bilan baribir saqlanadi). Boshqa
   * filial kaliti kiritilsa navbat tozalanadi — eski filial hodisalari yangisiga ketmasin.
   */
  async configure(input: { url: string; key: string; force?: boolean }): Promise<NyffView> {
    const { url, key, branchName } = await this.probe(input);
    if (keyBranch(this.key) !== keyBranch(key)) await this.outbox.clear();
    await this.settings.set(SETTING.nyffUrl, url);
    await this.settings.set(SETTING.nyffKey, key);
    await this.settings.set(SETTING.nyffBranchName, branchName);
    // boshqa markaz / filial — eski "oxirgi javob" endi tegishli emas
    await this.settings.set(SETTING.nyffLastSeenAt, branchName !== null ? new Date().toISOString() : null);
    this.url = url;
    this.key = key;
    this.lastError = branchName !== null ? null : 'network';
    this.logger.log(`Sozlandi: ${url}, ${keyBranch(key)}${branchName ? ` (${branchName})` : ' — markaz javob bermadi'}`);
    await this.retryNow();
    return this.view();
  }

  /**
   * Saqlashdan oldin: bu kalit qaysi filialniki. `changed` — birinchi ulanish yoki boshqa filial: ekran filial nomini
   * tasdiqlatadi (boshqa filial kaliti kiritilsa xodimlar va oylik o'sha filialga yozilib qoladi).
   */
  async check(input: { url: string; key: string }): Promise<{ branchName: string | null; changed: boolean }> {
    const { key, branchName } = await this.probe(input);
    return { branchName, changed: keyBranch(this.key) !== keyBranch(key) };
  }

  /** Shakl → markazga `ping`. Javob bo'lmasa — xato ([force] bo'lsa `branchName: null`). */
  private async probe(input: { url: string; key: string; force?: boolean }) {
    const url = normalizeUrl(input.url);
    if (!url) {
      throw appError(HttpStatus.BAD_REQUEST, 'NYFF_INVALID_URL', "Server manzili noto'g'ri — masalan: https://fast.newyork24.uz");
    }
    const key = input.key.trim();
    if (!NYFF_KEY_PATTERN.test(key)) {
      throw appError(
        HttpStatus.BAD_REQUEST,
        'NYFF_INVALID_KEY',
        "HR kaliti noto'g'ri — NYFF admin panel → Filiallar → «HR kaliti» dan nusxalang",
      );
    }

    try {
      const answer = await nyffClient.ping(url, key);
      return { url: answer.url, key, branchName: answer.branch?.name ?? null };
    } catch (error) {
      if (error instanceof NyffError && classifyStatus(error.status) === 'unauthorized') throw keyRejected();
      if (!input.force) throw unreachable(url);
    }
    return { url, key, branchName: null };
  }

  /** Saqlangan manzil va kalit bilan markazni tekshirish ("Sinov"); filial nomi yangilanadi. */
  async test(): Promise<NyffView> {
    const { url, key } = this;
    if (!url || !key) throw appError(HttpStatus.BAD_REQUEST, 'NYFF_NOT_CONFIGURED', 'NYFF ulanmagan');
    const error = await this.ping(url, key);
    if (error) throw error === 'unauthorized' ? keyRejected() : unreachable(url);
    return this.view();
  }

  /** Uzish: sozlamalar va navbat o'chadi — keyingi hodisalar yuborilmaydi. */
  async disconnect(): Promise<NyffView> {
    this.url = null;
    this.key = null;
    this.lastError = null;
    for (const key of [SETTING.nyffUrl, SETTING.nyffKey, SETTING.nyffBranchName, SETTING.nyffLastSentAt, SETTING.nyffLastSeenAt]) {
      await this.settings.set(key, null);
    }
    await this.outbox.clear();
    this.logger.log('Uzildi');
    return this.view();
  }

  // ───────────────────────── "tirikman" ─────────────────────────

  /** Har 5 daqiqada (va ishga tushganda) — sozlangan bo'lsa markazga ping. */
  @Interval(NYFF_PING_MS)
  async heartbeat(): Promise<void> {
    const { url, key } = this;
    if (url && key) await this.ping(url, key);
  }

  /**
   * Ping: javob bo'lsa — `lastSeenAt`, filial nomi, xato tozalanadi va kutib turgan navbat darhol yuboriladi; bo'lmasa
   * — `lastError` (`unauthorized` / `network` / markaz kodi). Natija: xato kodi yoki `null`. Shu orada sozlama
   * almashgan bo'lsa — natija yozilmaydi.
   */
  private async ping(url: string, key: string): Promise<string | null> {
    try {
      const { branch, url: actual } = await nyffClient.ping(url, key);
      if (this.url !== url || this.key !== key) return null;
      if (actual !== url) {
        this.logger.log(`Server manzili: ${actual}`);
        await this.settings.set(SETTING.nyffUrl, actual);
        this.url = actual;
      }
      if (branch?.name) await this.settings.set(SETTING.nyffBranchName, branch.name);
      await this.markSeen();
      await this.retryNow();
      return null;
    } catch (error) {
      const code = error instanceof NyffError ? connectionError(error.status, error.code) : 'network';
      if (this.url !== url || this.key !== key) return code;
      if (code !== this.lastError) this.logger.warn(`Markaz bilan aloqa yo'q (ping): ${code}`);
      this.lastError = code;
      return code;
    }
  }

  /** Markaz javob berdi — vaqt yoziladi, xato tozalanadi. */
  private async markSeen(): Promise<void> {
    await this.settings.set(SETTING.nyffLastSeenAt, new Date().toISOString());
    if (this.lastError) this.logger.log('Markaz bilan aloqa tiklandi');
    this.lastError = null;
  }

  // ───────────────────────── navbat ─────────────────────────

  /**
   * Yangi hodisa: NYFF sozlangan, terminalda Kirish / Chiqish bosilgan va 24 soatdan eski bo'lmasa — navbatga va
   * darhol yuborishga. Hech qachon xato tashlamaydi (hodisani saqlash buzilmasin).
   */
  async enqueue(event: NyffSourceEvent): Promise<void> {
    if (!this.configured || !isForwardable(event, new Date())) return;
    try {
      await this.outbox.insert({
        employeeNo: event.employeeNo.slice(0, 32),
        occurredAt: event.occurredAt,
        status: event.rawStatus as NyffStatus,
        device: event.device.slice(0, 100),
      });
    } catch (error) {
      this.logger.warn(`Navbatga qo'yilmadi: ${(error as Error).message}`);
      return;
    }
    void this.drain();
  }

  @Interval(NYFF_TICK_MS)
  async tick(): Promise<void> {
    await this.drain();
  }

  /** Muddati kelgan hodisalarni yuboradi (bir vaqtda bitta yuborish; band bo'lsa — tugagach yana bir aylanish). */
  async drain(): Promise<void> {
    if (!this.configured) return;
    if (this.draining) {
      this.again = true;
      return;
    }
    this.draining = true;
    try {
      do {
        this.again = false;
        await this.prune();
        while (this.configured) {
          const batch = await this.outbox.find({
            // bazaning vaqti bilan — `retryNow` ham `now()` qo'yadi (JS vaqti millisekundgacha: bir xil millisekundda
            // qo'yilgan qator "hali erta" bo'lib qolardi)
            where: { nextAttemptAt: Raw((column) => `${column} <= now()`) },
            order: { occurredAt: 'ASC', id: 'ASC' },
            take: NYFF_BATCH_SIZE,
          });
          if (batch.length === 0 || !(await this.send(batch))) break;
        }
      } while (this.again && this.configured);
    } catch (error) {
      this.logger.warn(`Navbat: ${(error as Error).message}`);
    } finally {
      this.draining = false;
    }
  }

  /** Bitta to'plam. `true` — navbat oldinga siljidi (yuborildi yoki rad etilib o'chirildi), `false` — kutish kerak. */
  private async send(batch: NyffOutbox[]): Promise<boolean> {
    const url = this.url as string;
    const key = this.key as string;
    const ids = batch.map((row) => row.id);
    try {
      const result = await nyffClient.push(url, key, batch.map(toPayload));
      await this.outbox.delete({ id: In(ids) });
      await this.settings.set(SETTING.nyffLastSentAt, new Date().toISOString());
      await this.markSeen();
      this.logger.log(`${batch.length} ta hodisa yuborildi (saqlandi: ${result?.saved ?? '?'}, kassir emas: ${result?.ignored ?? '?'})`);
      // aloqa bor — xatodan keyin kutib turganlar ham shu aylanishda
      await this.resetBackoff();
      return true;
    } catch (error) {
      // so'rov paytida sozlama almashgan (yangi kalit / manzil) — eski kalitning xatosi hisobga olinmaydi, darhol qayta
      if (this.url !== url || this.key !== key) {
        this.again = true;
        return false;
      }
      const status = error instanceof NyffError ? error.status : 0;
      const code = error instanceof NyffError ? error.code : 'network';
      const outcome = classifyStatus(status);
      if (outcome === 'rejected') {
        await this.outbox.delete({ id: In(ids) });
        this.lastError = code;
        this.logger.error(`Markaz to'plamni rad etdi (${status} ${code}) — ${batch.length} ta hodisa navbatdan o'chirildi`);
        return true;
      }
      const errorCode = connectionError(status, code);
      if (errorCode !== this.lastError) this.logger.warn(`Markazga yuborilmadi: ${errorCode} — navbatda ${batch.length}+ ta`);
      this.lastError = errorCode;
      const attempts = Math.max(...batch.map((row) => row.attempts)) + 1;
      const delay = outcome === 'unauthorized' ? NYFF_UNAUTHORIZED_RETRY_MS : retryDelay(attempts);
      await this.outbox.update(
        { id: In(ids) },
        { attempts, nextAttemptAt: new Date(Date.now() + delay), lastError: errorCode.slice(0, 500) },
      );
      return false;
    }
  }

  /** 24 soatdan eski hodisalar — markazga foydasiz, yuborilmay o'chiriladi. */
  private async prune(): Promise<void> {
    const result = await this.outbox.delete({ occurredAt: LessThan(new Date(Date.now() - NYFF_MAX_AGE_MS)) });
    if (result.affected) this.logger.warn(`${result.affected} ta eski hodisa yuborilmay o'chirildi (24 soatdan oshgan)`);
  }

  /** Kutib turgan hodisalar darhol yuborilsin (sozlama o'zgardi yoki markaz tekshirildi). */
  private async retryNow(): Promise<void> {
    await this.resetBackoff();
    void this.drain();
  }

  private async resetBackoff(): Promise<void> {
    await this.outbox
      .createQueryBuilder()
      .update()
      .set({ nextAttemptAt: () => 'now()' })
      .where('"nextAttemptAt" > now()')
      .execute();
  }
}

function toPayload(row: NyffOutbox): NyffEventPayload {
  return { employeeNo: row.employeeNo, occurredAt: row.occurredAt.toISOString(), status: row.status, device: row.device };
}

function keyRejected() {
  return appError(
    HttpStatus.BAD_REQUEST,
    'NYFF_KEY_REJECTED',
    'Markaz bu kalitni qabul qilmadi — NYFF admin paneldan yangisini nusxalang',
  );
}

function unreachable(url: string) {
  return appError(
    HttpStatus.BAD_GATEWAY,
    'NYFF_UNREACHABLE',
    `Markazga ulanib bo'lmadi (${url}) — manzil va internetni tekshiring`,
  );
}
