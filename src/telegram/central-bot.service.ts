import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { nyffClient, NyffError } from '../nyff/nyff.client';
import { classifyStatus, connectionError, keyBranch } from '../nyff/nyff.logic';
import { NyffService } from '../nyff/nyff.service';
import { CENTRAL_SLOW_RETRY_MS, CENTRAL_SYNC_MS, centralFrom } from './central-bot';
import { TelegramService } from './telegram.service';

/**
 * Umumiy HR boti (2026-12-22) — hamma filialga bitta Telegram bot. NYFF ulangan bo'lsa markazdan har 5 soniyada
 * so'raladi: bot sozlamalari (token, til, rejim, filial nomi, rahbarlar) va shu filial xodimlarining Start / Stop
 * so'rovlari. Umumiy bot ulangan bo'lsa filial o'zi unga o'tadi, markazda o'chirilsa yoki NYFF uzilsa — o'z botiga
 * qaytadi. Markaz javob bermay turganda oxirgi olingan sozlamalar bilan ishlayveradi.
 */
@Injectable()
export class CentralBotService {
  private readonly logger = new Logger('CentralBot');
  private syncing = false;
  /** qaysi markaz / kalit bilan gaplashilyapti — o'zgarsa hammasi boshidan */
  private connected = '';
  private revision: string | undefined;
  /** bajarilgan, lekin markazga hali aytilmagan so'rovlar — qayta kelsa ikkinchi marta bajarilmaydi */
  private readonly handled = new Set<number>();
  private retryAt = 0;
  private lastError: string | null = null;

  constructor(
    private readonly nyff: NyffService,
    private readonly telegram: TelegramService,
  ) {}

  @Interval(CENTRAL_SYNC_MS)
  async sync(): Promise<void> {
    const connection = this.nyff.connection;
    if (this.syncing || connection === undefined || !this.telegram.ready) return;
    this.syncing = true;
    try {
      if (!connection) {
        this.reset('');
        await this.telegram.applyCentral(null, false);
        return;
      }
      const id = `${connection.url} ${connection.key}`;
      if (id !== this.connected) this.reset(id);
      if (Date.now() < this.retryAt) return;
      // yangi so'rovlar bo'lsa — bajarilgani darhol aytiladi (va qolganlari olinadi)
      while (await this.exchange(connection.url, connection.key));
      if (this.lastError) this.logger.log('Umumiy bot: markaz bilan aloqa tiklandi');
      this.lastError = null;
    } catch (error) {
      this.failed(error as Error);
    } finally {
      this.syncing = false;
    }
  }

  /** Bitta so'rov-javob. `true` — yangi so'rovlar bajarildi, yana so'rash kerak. */
  private async exchange(url: string, key: string): Promise<boolean> {
    const done = [...this.handled];
    const answer = await nyffClient.botSync(url, key, { done, revision: this.revision });
    // so'rov paytida NYFF sozlamasi almashgan — bu javob endi tegishli emas
    const current = this.nyff.connection;
    if (current?.url !== url || current.key !== key) return false;

    for (const id of done) this.handled.delete(id);
    if (answer.config) {
      await this.telegram.applyCentral(centralFrom(answer.config, keyBranch(key) as string), true);
      this.revision = answer.revision;
    }
    const fresh = answer.requests.filter((request) => !this.handled.has(request.id));
    for (const request of fresh) {
      await this.telegram.handleCentral(request);
      this.handled.add(request.id);
    }
    return fresh.length > 0;
  }

  private reset(connected: string) {
    this.connected = connected;
    this.revision = undefined;
    this.handled.clear();
    this.retryAt = 0;
    this.lastError = null;
  }

  private failed(error: Error) {
    const code = error instanceof NyffError ? connectionError(error.status, error.code) : error.message;
    if (code !== this.lastError) this.logger.warn(`Umumiy bot: markazdan so'rab bo'lmadi — ${code}`);
    this.lastError = code;
    // markaz eski versiyada (404) yoki kalit yangilangan — tez-tez so'rash befoyda
    if (
      error instanceof NyffError &&
      (error.status === 404 || classifyStatus(error.status) === 'unauthorized')
    ) {
      this.retryAt = Date.now() + CENTRAL_SLOW_RETRY_MS;
    }
  }
}
