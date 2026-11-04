import { HttpStatus, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { In, LessThan, LessThanOrEqual, Repository } from 'typeorm';
import { appError, notFound } from '../common/errors';
import { SETTING, SettingsService } from '../settings/settings.service';
import { Staff } from '../staff/staff.entity';
import { callTelegram, escapeHtml, sendPhoto, sendText, TelegramApiError, type TelegramUpdate, type TelegramUser } from './telegram.api';
import { TelegramOutbox, TelegramSubscriber } from './telegram.entities';
import { text, type BotLanguage } from './telegram.texts';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Kelib-ketish xabarlari: `all` — har bir hodisa, `first` — xodim uchun kuniga faqat birinchisi (ishga kelish). */
export const EVENT_MODES = ['all', 'first'] as const;
export type EventMode = (typeof EVENT_MODES)[number];

/**
 * Bot holati, obuna havolalari (long polling — tashqi manzil kerak emas) va chiquvchi xabarlar navbati.
 */
@Injectable()
export class TelegramService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private token: string | null = null;
  private language: BotLanguage = 'uz';
  private mode: EventMode = 'all';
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
    const values = await this.settings.getMany([SETTING.telegramToken, SETTING.telegramLanguage, SETTING.telegramEventMode]);
    this.token = values[SETTING.telegramToken];
    this.language = values[SETTING.telegramLanguage] === 'ru' ? 'ru' : 'uz';
    this.mode = values[SETTING.telegramEventMode] === 'first' ? 'first' : 'all';
    if (this.token) this.startPolling();
  }

  onModuleDestroy() {
    this.polling?.abort();
  }

  get lang(): BotLanguage {
    return this.language;
  }

  get eventMode(): EventMode {
    return this.mode;
  }

  get configured(): boolean {
    return Boolean(this.token);
  }

  async state() {
    const values = await this.settings.getMany([SETTING.telegramUsername, SETTING.telegramManagerToken]);
    const username = this.token ? values[SETTING.telegramUsername] : null;
    const managerToken = values[SETTING.telegramManagerToken];
    const subscribers = await this.subscribers.find({ relations: { staff: true }, order: { id: 'ASC' } });
    return {
      configured: this.configured,
      botUsername: username,
      managerLink: username && managerToken ? `https://t.me/${username}?start=M-${managerToken}` : null,
      language: this.language,
      eventMode: this.mode,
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

  async setToken(token: string) {
    let bot: TelegramUser;
    try {
      bot = await callTelegram<TelegramUser>(token, 'getMe');
      // Webhook o'rnatilgan bo'lsa getUpdates ishlamaydi
      await callTelegram(token, 'deleteWebhook', { drop_pending_updates: false });
    } catch {
      throw appError(HttpStatus.BAD_REQUEST, 'TELEGRAM_TOKEN_INVALID', "Bot tokeni noto'g'ri yoki Telegramga ulanib bo'lmadi");
    }
    const previous = this.token;
    await this.settings.set(SETTING.telegramToken, token);
    await this.settings.set(SETTING.telegramUsername, bot.username ?? null);
    if (!(await this.settings.get(SETTING.telegramManagerToken))) {
      await this.settings.set(SETTING.telegramManagerToken, randomBytes(12).toString('base64url'));
    }
    if (previous !== token) await this.settings.set(SETTING.telegramOffset, null);
    this.token = token;
    this.startPolling();
    return this.state();
  }

  async clearToken() {
    this.polling?.abort();
    this.polling = null;
    this.token = null;
    await this.settings.set(SETTING.telegramToken, null);
    await this.settings.set(SETTING.telegramUsername, null);
    await this.settings.set(SETTING.telegramOffset, null);
    return this.state();
  }

  async updateSettings(changes: { language?: BotLanguage; eventMode?: EventMode }) {
    if (changes.language) {
      this.language = changes.language;
      await this.settings.set(SETTING.telegramLanguage, changes.language);
    }
    if (changes.eventMode) {
      this.mode = changes.eventMode;
      await this.settings.set(SETTING.telegramEventMode, changes.eventMode);
    }
    return this.state();
  }

  async regenerateManagerToken() {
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
    const managers = await this.subscribers.findBy({ kind: 'manager' });
    await this.enqueue(
      managers.map((m) => m.chatId),
      text(this.language, 'test'),
    );
    return { sent: managers.length };
  }

  /** Xabarni navbatga qo'yadi (bir chatga bir marta). Rasm faqat navbatda turadi — yetkazilgach o'chiriladi. */
  async enqueue(chatIds: string[], message: string, photo: Buffer | null = null) {
    const unique = [...new Set(chatIds)];
    if (unique.length === 0 || !this.token) return;
    await this.outbox.insert(unique.map((chatId) => ({ chatId, text: message, photo, status: 'pending' as const })));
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
    const token = this.token as string;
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
          await this.subscribers.delete({ chatId: message.chatId });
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

  // ---------------------------------------------------------------- polling

  private startPolling() {
    this.polling?.abort();
    const controller = new AbortController();
    this.polling = controller;
    void this.pollLoop(controller.signal);
  }

  private async pollLoop(signal: AbortSignal) {
    let offset = Number((await this.settings.get(SETTING.telegramOffset)) ?? 0);
    while (!signal.aborted && this.token) {
      const token = this.token;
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
      await this.subscribers.delete({ chatId });
      await reply(text(this.language, 'stopped'));
      return;
    }
    if (command !== '/start') {
      await reply(text(this.language, 'help'));
      return;
    }

    const telegramName = describeUser(message.from);
    if (payload.startsWith('M-')) {
      const managerToken = await this.settings.get(SETTING.telegramManagerToken);
      if (!managerToken || payload.slice(2) !== managerToken) return void (await reply(text(this.language, 'invalidLink')));
      if (await this.subscribers.existsBy({ chatId, kind: 'manager' })) return void (await reply(text(this.language, 'already')));
      await this.subscribers.save(this.subscribers.create({ chatId, kind: 'manager', staffId: null, telegramName }));
      await reply(text(this.language, 'welcomeManager'));
      return;
    }
    if (payload.startsWith('S-')) {
      const staff = await this.staff.findOneBy({ telegramToken: payload.slice(2) });
      if (!staff) return void (await reply(text(this.language, 'invalidLink')));
      if (await this.subscribers.existsBy({ chatId, kind: 'staff', staffId: staff.id })) {
        return void (await reply(text(this.language, 'already')));
      }
      await this.subscribers.save(this.subscribers.create({ chatId, kind: 'staff', staffId: staff.id, telegramName }));
      await reply(text(this.language, 'welcomeStaff', { name: escapeHtml(`${staff.firstName} ${staff.lastName}`) }));
      return;
    }
    await reply(text(this.language, payload ? 'invalidLink' : 'help'));
  }
}

function describeUser(user: TelegramUser | undefined): string | null {
  if (!user) return null;
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  return [name, user.username ? `@${user.username}` : ''].filter(Boolean).join(' ').slice(0, 255) || null;
}
