import { HttpStatus, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { In, IsNull, LessThan, LessThanOrEqual, Repository, type FindOptionsWhere } from 'typeorm';
import { appError, notFound } from '../common/errors';
import { SETTING, SettingsService } from '../settings/settings.service';
import { Staff } from '../staff/staff.entity';
import { botIdOf, parseCentral, staffLink, type CentralBot, type CentralRequest } from './central-bot';
import { callTelegram, escapeHtml, sendPhoto, sendText, TelegramApiError, type TelegramUpdate, type TelegramUser } from './telegram.api';
import { TelegramOutbox, TelegramSubscriber } from './telegram.entities';
import { text, type BotLanguage } from './telegram.texts';

/** Navbatdagi xabarning boti hozir ulanmagan — shuncha kutib qayta tekshiriladi. */
const BOT_WAIT_MS = 10 * 60_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Kelib-ketish xabarlari: `all` — har bir hodisa, `first` — xodim uchun kuniga faqat birinchisi (ishga kelish). */
export const EVENT_MODES = ['all', 'first'] as const;
export type EventMode = (typeof EVENT_MODES)[number];

/**
 * Bot holati, obuna havolalari va chiquvchi xabarlar navbati. Ikki rejim:
 * - **o'z boti** — token shu yerda kiritiladi, botni dasturning o'zi tinglaydi (long polling — tashqi manzil kerak emas);
 * - **umumiy bot** (`central`, 2026-12-22) — hamma filialga bitta bot: token, til, rejim va rahbarlar NYFF markazidan
 *   (`CentralBotService`), botni markaz tinglaydi (Telegram bitta botni faqat bitta joyda tinglashga ruxsat beradi).
 *   Xodimlar obunasi va xabarlarni yuborish — baribir shu yerda.
 */
@Injectable()
export class TelegramService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  /** o'z botining tokeni (umumiy bot rejimida ishlatilmaydi, lekin saqlanadi — umumiy bot uzilsa shu bot davom etadi) */
  private localToken: string | null = null;
  private localLanguage: BotLanguage = 'uz';
  private localMode: EventMode = 'all';
  private central: CentralBot | null = null;
  /** o'z boti umumiy bot bo'lib qolgan: NYFF uzilsa ham uni markaz tinglaydi, bu yerda tinglash unga xalaqit beradi */
  private handedOver = false;
  private loaded = false;
  private polling: AbortController | null = null;
  private sending = false;
  private pausedUntil = 0;

  constructor(
    private readonly settings: SettingsService,
    @InjectRepository(TelegramSubscriber) private readonly subscribers: Repository<TelegramSubscriber>,
    @InjectRepository(TelegramOutbox) private readonly outbox: Repository<TelegramOutbox>,
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
  ) {}

  async onApplicationBootstrap() {
    const values = await this.settings.getMany([
      SETTING.telegramToken,
      SETTING.telegramLanguage,
      SETTING.telegramEventMode,
      SETTING.telegramCentral,
      SETTING.telegramHandedOver,
    ]);
    this.localToken = values[SETTING.telegramToken];
    this.localLanguage = values[SETTING.telegramLanguage] === 'ru' ? 'ru' : 'uz';
    this.localMode = values[SETTING.telegramEventMode] === 'first' ? 'first' : 'all';
    this.central = parseCentral(values[SETTING.telegramCentral]);
    this.handedOver = values[SETTING.telegramHandedOver] !== null;
    this.loaded = true;
    this.listen();
  }

  onModuleDestroy() {
    this.polling?.abort();
  }

  /** Sozlamalar bazadan o'qilganmi (dastur endi ishga tushayotganda — yo'q). */
  get ready(): boolean {
    return this.loaded;
  }

  get lang(): BotLanguage {
    return this.central?.language ?? this.localLanguage;
  }

  get eventMode(): EventMode {
    return this.central?.eventMode ?? this.localMode;
  }

  get configured(): boolean {
    return Boolean(this.token);
  }

  /** Umumiy botda — xabarga yoziladigan filial nomi; o'z botida — `null` (bitta filial, yozish shart emas). */
  get branchName(): string | null {
    return this.central?.branchName ?? null;
  }

  /** Umumiy bot — ekran uchun; ulanmagan bo'lsa `null`. */
  get centralView(): { username: string; branchName: string; managers: number } | null {
    return this.central && { username: this.central.username, branchName: this.central.branchName, managers: this.central.managers.length };
  }

  private get token(): string | null {
    return this.central?.token ?? this.localToken;
  }

  /** Shu bot obunachilari: eski yozuvlarda bot noma'lum (`null`) — ular ham. */
  private mine(where: FindOptionsWhere<TelegramSubscriber>): FindOptionsWhere<TelegramSubscriber>[] {
    const botId = botIdOf(this.token);
    return botId ? [{ ...where, botId }, { ...where, botId: IsNull() }] : [where];
  }

  /**
   * Umumiy bot sozlamalari keldi / o'zgardi (`CentralBotService`); `null` — umumiy bot yo'q, o'z botiga qaytiladi. O'z
   * botini tinglash faqat o'z rejimida. [fromCenter] — markazning javobi (`false` — NYFF uzildi: bot markazda
   * ishlayveradi).
   */
  async applyCentral(next: CentralBot | null, fromCenter: boolean) {
    const before = this.central;
    const own = botIdOf(this.localToken);
    const handedOver = next ? own !== null && botIdOf(next.token) === own : this.handedOver && !fromCenter;
    const sameOwner = handedOver === this.handedOver;
    if (!sameOwner) await this.setHandedOver(handedOver);
    if (JSON.stringify(before) === JSON.stringify(next)) {
      if (!sameOwner) this.listen();
      return;
    }
    await this.settings.set(SETTING.telegramCentral, next && JSON.stringify(next));
    this.central = next;
    if (next) {
      this.polling?.abort();
      this.polling = null;
      if (before?.username !== next.username) this.logger.log(`Umumiy bot: @${next.username} (${next.branchName})`);
    } else {
      this.logger.log(this.localToken ? "Umumiy bot uzildi — o'z boti davom etadi" : 'Umumiy bot uzildi');
      this.listen();
    }
  }

  private async setHandedOver(handedOver: boolean) {
    await this.settings.set(SETTING.telegramHandedOver, handedOver ? '1' : null);
    this.handedOver = handedOver;
  }

  /** Umumiy bot rejimida bu yerdagi sozlamalar o'zgartirilmaydi — hammasi NYFF admin panelida. */
  private assertLocal() {
    if (this.central) {
      throw appError(
        HttpStatus.CONFLICT,
        'TELEGRAM_CENTRAL',
        'Bot NYFF markazidan boshqariladi — admin panel → AI → Telegram → HR boti',
      );
    }
  }

  async state() {
    const { central } = this;
    const values = await this.settings.getMany([SETTING.telegramUsername, SETTING.telegramManagerToken]);
    const username = central?.username ?? (this.localToken ? values[SETTING.telegramUsername] : null);
    const managerToken = central ? null : values[SETTING.telegramManagerToken];
    // umumiy botda rahbarlar — markazda
    const subscribers = await this.subscribers.find({
      where: this.mine(central ? { kind: 'staff' } : {}),
      relations: { staff: true },
      order: { id: 'ASC' },
    });
    return {
      configured: this.configured,
      botUsername: username,
      managerLink: username && managerToken ? `https://t.me/${username}?start=M-${managerToken}` : null,
      language: this.lang,
      eventMode: this.eventMode,
      central: central && { branchName: central.branchName, managers: central.managers.length },
      subscribers: subscribers.map((s) => ({
        id: s.id,
        chatId: s.chatId,
        kind: s.kind,
        staffId: s.staffId,
        staffName: s.staff?.fullName ?? null,
        telegramName: s.telegramName,
        createdAt: s.createdAt,
      })),
      pendingMessages: await this.outbox.countBy({ status: 'pending' }),
    };
  }

  /** Xodimning shaxsiy havolasi; bot ulanmagan bo'lsa — `null`. */
  async staffLink(staffToken: string): Promise<string | null> {
    if (this.central) return staffLink(this.central.username, staffToken, this.central.branchId);
    const username = this.localToken ? await this.settings.get(SETTING.telegramUsername) : null;
    return username ? staffLink(username, staffToken, null) : null;
  }

  /** Shu xodimlardan qaysilari (hozirgi botda) obuna bo'lgan. */
  async subscribedStaff(ids: number[]): Promise<Set<number>> {
    if (ids.length === 0) return new Set();
    const rows = await this.subscribers.find({ where: this.mine({ kind: 'staff', staffId: In(ids) }), select: { staffId: true } });
    return new Set(rows.map((row) => row.staffId as number));
  }

  /** Xabar oluvchilar: xodimning o'zi (obuna bo'lgan chatlari) va [includeManagers] bo'lsa rahbarlar. */
  async recipients(staffId: number, includeManagers: boolean): Promise<string[]> {
    const own = await this.subscribers.find({ where: this.mine({ kind: 'staff', staffId }), select: { chatId: true } });
    return [...(includeManagers ? await this.managers() : []), ...own.map((row) => row.chatId)];
  }

  /** Rahbarlar: umumiy botda — markaz bergan ro'yxat, o'z botida — havola orqali obuna bo'lganlar. */
  private async managers(): Promise<string[]> {
    if (this.central) return this.central.managers;
    const rows = await this.subscribers.find({ where: this.mine({ kind: 'manager' }), select: { chatId: true } });
    return rows.map((row) => row.chatId);
  }

  async setToken(token: string) {
    this.assertLocal();
    let bot: TelegramUser;
    try {
      bot = await callTelegram<TelegramUser>(token, 'getMe');
      // Webhook o'rnatilgan bo'lsa getUpdates ishlamaydi
      await callTelegram(token, 'deleteWebhook', { drop_pending_updates: false });
    } catch {
      throw appError(HttpStatus.BAD_REQUEST, 'TELEGRAM_TOKEN_INVALID', "Bot tokeni noto'g'ri yoki Telegramga ulanib bo'lmadi");
    }
    const previous = this.localToken;
    if (this.handedOver) await this.setHandedOver(false);
    // boshqa bot — eskisining navbatdagi xabarlari endi yetib bormaydi
    const previousId = botIdOf(previous);
    if (previousId && previousId !== botIdOf(token)) {
      await this.outbox.update(
        { status: 'pending', botId: previousId },
        { status: 'failed', photo: null, lastError: 'Bot almashtirilgan' },
      );
    }
    await this.settings.set(SETTING.telegramToken, token);
    await this.settings.set(SETTING.telegramUsername, bot.username ?? null);
    if (!(await this.settings.get(SETTING.telegramManagerToken))) {
      await this.settings.set(SETTING.telegramManagerToken, randomBytes(12).toString('base64url'));
    }
    if (previous !== token) await this.settings.set(SETTING.telegramOffset, null);
    this.localToken = token;
    this.listen();
    return this.state();
  }

  async clearToken() {
    this.assertLocal();
    this.polling?.abort();
    this.polling = null;
    this.localToken = null;
    if (this.handedOver) await this.setHandedOver(false);
    await this.settings.set(SETTING.telegramToken, null);
    await this.settings.set(SETTING.telegramUsername, null);
    await this.settings.set(SETTING.telegramOffset, null);
    return this.state();
  }

  async updateSettings(changes: { language?: BotLanguage; eventMode?: EventMode }) {
    this.assertLocal();
    if (changes.language) {
      this.localLanguage = changes.language;
      await this.settings.set(SETTING.telegramLanguage, changes.language);
    }
    if (changes.eventMode) {
      this.localMode = changes.eventMode;
      await this.settings.set(SETTING.telegramEventMode, changes.eventMode);
    }
    return this.state();
  }

  async regenerateManagerToken() {
    this.assertLocal();
    await this.settings.set(SETTING.telegramManagerToken, randomBytes(12).toString('base64url'));
    // Eski havola orqali obuna bo'lgan rahbarlar ham chiqariladi
    await this.subscribers.delete({ kind: 'manager' });
    return this.state();
  }

  async removeSubscriber(id: number) {
    const subscriber = await this.subscribers.findOneBy({ id });
    if (!subscriber) throw notFound('Obunachi topilmadi');
    await this.subscribers.remove(subscriber);
  }

  async sendTest() {
    if (!this.token) throw appError(HttpStatus.BAD_REQUEST, 'TELEGRAM_NOT_CONFIGURED', 'Bot ulanmagan');
    const managers = await this.managers();
    const branch = this.branchName;
    await this.enqueue(managers, text(this.lang, 'test') + (branch ? `\n🏢 <b>${escapeHtml(branch)}</b>` : ''));
    return { sent: managers.length };
  }

  /** Xabarni navbatga qo'yadi (bir chatga bir marta). Rasm faqat navbatda turadi — yetkazilgach o'chiriladi. */
  async enqueue(chatIds: string[], message: string, photo: Buffer | null = null) {
    const unique = [...new Set(chatIds)];
    if (unique.length === 0 || !this.token) return;
    const botId = botIdOf(this.token);
    await this.outbox.insert(unique.map((chatId) => ({ chatId, text: message, photo, status: 'pending' as const, botId })));
  }

  // ---------------------------------------------------------------- navbat

  @Interval(1000)
  async drainOutbox() {
    if (this.sending || !this.token || Date.now() < this.pausedUntil) return;
    this.sending = true;
    try {
      const batch = await this.outbox.find({
        where: { status: 'pending', nextAttemptAt: LessThanOrEqual(new Date()) },
        order: { id: 'ASC' },
        take: 25,
      });
      for (const message of batch) {
        if (!this.token || Date.now() < this.pausedUntil) break;
        await this.deliver(message);
        // Telegram cheklovi: sekundiga ~30 ta xabar
        await sleep(50);
      }
    } catch (error) {
      this.logger.warn(`Navbat: ${(error as Error).message}`);
    } finally {
      this.sending = false;
    }
  }

  /** Har soatda: 7 kundan beri yetkazilmagan xabarlar (rasmi bilan) bekor qilinadi, eski yozuvlar o'chiriladi. */
  @Interval(3_600_000)
  async pruneOutbox() {
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const stale = await this.outbox.find({ where: { status: 'pending', createdAt: LessThan(weekAgo) }, select: { id: true } });
    if (stale.length) {
      await this.outbox.update(
        { id: In(stale.map((m) => m.id)) },
        { status: 'failed', photo: null, lastError: '7 kun ichida yetkazilmadi' },
      );
    }
    await this.outbox.delete({ status: In(['sent', 'failed']), createdAt: LessThan(weekAgo) });
  }

  /** Yuborilgan yoki bekor qilingan xabarning rasmi darhol o'chiriladi — faqat kutayotgan xabarda rasm turadi. */
  private async deliver(message: TelegramOutbox) {
    const token = this.tokenFor(message.botId);
    if (!token) {
      // umumiy bot uzilgan — qaytib ulansa yetib boradi (bo'lmasa 7 kundan keyin bekor qilinadi)
      await this.outbox.update(message.id, { nextAttemptAt: new Date(Date.now() + BOT_WAIT_MS) });
      return;
    }
    try {
      const photo = message.photo;
      if (photo) {
        try {
          await sendPhoto(token, message.chatId, photo, message.text);
        } catch (error) {
          // Rasm bilan o'tmasa matnning o'zi yuboriladi
          if (error instanceof TelegramApiError && error.status === 400) await sendText(token, message.chatId, message.text);
          else throw error;
        }
      } else {
        await sendText(token, message.chatId, message.text);
      }
      await this.outbox.update(message.id, { status: 'sent', photo: null, lastError: null });
    } catch (error) {
      const apiError = error instanceof TelegramApiError ? error : null;
      const attempts = message.attempts + 1;
      if (apiError?.status === 429) {
        const wait = (apiError.retryAfter ?? 5) * 1000;
        this.pausedUntil = Date.now() + wait;
        await this.outbox.update(message.id, { nextAttemptAt: new Date(Date.now() + wait), lastError: apiError.message });
      } else if (apiError && (apiError.status === 403 || apiError.status === 400)) {
        // Bot bloklangan yoki chat yo'q — obuna o'chiriladi
        await this.outbox.update(message.id, { status: 'failed', photo: null, attempts, lastError: apiError.message.slice(0, 480) });
        if (apiError.status === 403 || /chat not found/i.test(apiError.message)) {
          for (const where of this.ofBot(message.chatId, message.botId)) await this.subscribers.delete(where);
        }
      } else {
        const delay = Math.min(10 * 60_000, attempts * 30_000);
        const failed = attempts >= 50;
        await this.outbox.update(message.id, {
          status: failed ? 'failed' : 'pending',
          ...(failed ? { photo: null } : {}),
          attempts,
          nextAttemptAt: new Date(Date.now() + delay),
          lastError: (error as Error).message.slice(0, 480),
        });
      }
    }
  }

  /** Xabar qaysi bot bilan navbatga qo'yilgan bo'lsa — o'sha (umumiy botga o'tishda kutib turganlari ham yetib boradi). */
  private tokenFor(botId: string | null): string | null {
    if (!botId) return this.token;
    return [this.central?.token, this.localToken].find((token) => botIdOf(token) === botId) ?? null;
  }

  /** Chatning shu botdagi (va boti noma'lum eski) obunalari — boshqa botdagisiga tegilmaydi. */
  private ofBot(chatId: string, botId: string | null): FindOptionsWhere<TelegramSubscriber>[] {
    return [{ chatId, botId: IsNull() }, ...(botId ? [{ chatId, botId }] : [])];
  }

  // ---------------------------------------------------------------- polling (faqat o'z boti)

  /** O'z botini tinglash — faqat umumiy bot yo'q va o'z boti markazga berilmagan bo'lsa. */
  private listen() {
    if (this.localToken && !this.central && !this.handedOver) this.startPolling();
  }

  private startPolling() {
    this.polling?.abort();
    const controller = new AbortController();
    this.polling = controller;
    void this.pollLoop(controller.signal);
  }

  private async pollLoop(signal: AbortSignal) {
    let offset = Number((await this.settings.get(SETTING.telegramOffset)) ?? 0);
    while (!signal.aborted && this.localToken) {
      const token = this.localToken;
      try {
        const updates = await callTelegram<TelegramUpdate[]>(
          token,
          'getUpdates',
          { offset, timeout: 25, allowed_updates: ['message'] },
          signal,
        );
        for (const update of updates) {
          offset = update.update_id + 1;
          await this.handleUpdate(token, update).catch((error) => this.logger.warn(`Bot: ${(error as Error).message}`));
        }
        if (updates.length) await this.settings.set(SETTING.telegramOffset, String(offset));
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof TelegramApiError && error.status === 401) {
          this.logger.error("Telegram tokeni bekor qilingan — polling to'xtatildi");
          return;
        }
        // 409 — boshqa joyda ham getUpdates ishlayapti
        await sleep(error instanceof TelegramApiError && error.status === 409 ? 15_000 : 5_000);
      }
    }
  }

  private async handleUpdate(token: string, update: TelegramUpdate) {
    const message = update.message;
    if (!message?.text) return;
    const chatId = String(message.chat.id);
    const [command, payload = ''] = message.text.trim().split(/\s+/, 2);
    const reply = (body: string) => sendText(token, chatId, body);

    if (command === '/stop') {
      for (const where of this.ofBot(chatId, botIdOf(token))) await this.subscribers.delete(where);
      await reply(text(this.lang, 'stopped'));
      return;
    }
    if (command !== '/start') {
      await reply(text(this.lang, 'help'));
      return;
    }

    const telegramName = describeUser(message.from);
    if (payload.startsWith('M-')) {
      const managerToken = await this.settings.get(SETTING.telegramManagerToken);
      if (!managerToken || payload.slice(2) !== managerToken) return void (await reply(text(this.lang, 'invalidLink')));
      if (await this.subscribers.existsBy(this.mine({ chatId, kind: 'manager' }))) return void (await reply(text(this.lang, 'already')));
      await this.subscribers.save(this.subscribers.create({ chatId, kind: 'manager', staffId: null, telegramName, botId: botIdOf(token) }));
      await reply(text(this.lang, 'welcomeManager'));
      return;
    }
    if (payload.startsWith('S-')) return void (await reply(await this.subscribeStaff(chatId, payload.slice(2), telegramName)));
    await reply(text(this.lang, payload ? 'invalidLink' : 'help'));
  }

  /** Xodim o'z havolasida Start bosdi: obuna yoziladi, javob matni qaytadi. */
  private async subscribeStaff(chatId: string, staffToken: string, telegramName: string | null): Promise<string> {
    const staff = await this.staff.findOneBy({ telegramToken: staffToken });
    if (!staff) return text(this.lang, 'invalidLink');
    const where = { chatId, kind: 'staff' as const, staffId: staff.id };
    const botId = botIdOf(this.token);
    if (await this.subscribers.existsBy(botId ? { ...where, botId } : where)) return text(this.lang, 'already');
    // boti noma'lum eski yozuv bo'lsa — endi shu botniki (takror yozilmaydi)
    await this.subscribers.delete({ ...where, botId: IsNull() });
    await this.subscribers.save(this.subscribers.create({ ...where, telegramName, botId }));
    return text(this.lang, 'welcomeStaff', { name: escapeHtml(`${staff.firstName} ${staff.lastName}`) });
  }

  /** Umumiy botga kelgan, markaz shu filialga uzatgan so'rov: javob navbat orqali (internet uzilsa ham yetib boradi). */
  async handleCentral(request: CentralRequest) {
    if (request.kind === 'notice') {
      const staff = request.uid ? await this.staff.findOne({ where: { uid: request.uid }, select: { id: true } }) : null;
      const managers = request.managers ? await this.managers() : [];
      await this.enqueue(staff ? await this.recipients(staff.id, request.managers) : managers, request.text[this.lang]);
      return;
    }
    if (request.kind === 'stop') {
      for (const where of this.ofBot(request.chatId, botIdOf(this.token))) await this.subscribers.delete(where);
      return;
    }
    const reply = await this.subscribeStaff(request.chatId, request.token, request.name.slice(0, 255) || null);
    const branch = this.branchName;
    await this.enqueue([request.chatId], branch ? `🏢 <b>${escapeHtml(branch)}</b>\n${reply}` : reply);
  }
}

function describeUser(user: TelegramUser | undefined): string | null {
  if (!user) return null;
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  return [name, user.username ? `@${user.username}` : ''].filter(Boolean).join(' ').slice(0, 255) || null;
}
