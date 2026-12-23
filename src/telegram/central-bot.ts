/**
 * Umumiy HR boti (NYFF markazi, 2026-12-22) — sof qoidalar, testlar `central-bot.spec.ts` da.
 *
 * Hamma filialga bitta bot: tokenni, tilni, rejimni va rahbarlar ro'yxatini markaz beradi (`POST /api/hr/bot/sync`),
 * botni ham faqat markaz tinglaydi. Bu yerda — xodimlar obunasi va xabar yuborish.
 */
import type { EventMode } from './telegram.service';
import type { BotLanguage } from './telegram.texts';

/** Markazdan so'rash oralig'i (xodim Start bosgach javob shuncha vaqt ichida keladi). */
export const CENTRAL_SYNC_MS = 5_000;
/** Markaz bu so'rovni bilmasa (eski versiya) yoki kalitni qabul qilmasa — shuncha kutib qayta so'raladi. */
export const CENTRAL_SLOW_RETRY_MS = 60_000;

/** Markaz bergan bot sozlamalari — bazada saqlanadi (`telegram.central`): internet yo'q paytda ham amal qiladi. */
export interface CentralBot {
  token: string;
  username: string;
  language: BotLanguage;
  eventMode: EventMode;
  /** xabarlarda ko'rinadigan filial nomi */
  branchName: string;
  /** xodim havolasi uchun (`S-<filial>-<kod>`) — HR kalitining filial qismi */
  branchId: string;
  /** shu filial xabarlarini oladigan rahbarlar (chat id) */
  managers: string[];
}

/** Markaz javobi (NYFF `API.md` 15.5). */
export interface CentralSync {
  revision: string;
  /** o'zgarmagan bo'lsa — yo'q */
  config?: {
    bot: { token: string; username: string } | null;
    language: string;
    eventMode: string;
    branchName: string;
    managers: string[];
  };
  requests: CentralRequest[];
}

/** Markaz botiga kelgan, shu filialga tegishli so'rov: xodim havolasida Start yoki `/stop` (botni bloklash ham). */
interface ChatRequest {
  id: number;
  kind: 'start' | 'stop';
  chatId: string;
  token: string;
  name: string;
}

/** Admin panelda to'lov yoki ruxsat kiritildi: tayyor matn (HTML, bot tili bo'yicha tanlanadi) shu xodimga, [managers] bo'lsa rahbarlarga ham. */
interface NoticeRequest {
  id: number;
  kind: 'notice';
  uid: string | null;
  managers: boolean;
  text: Record<BotLanguage, string>;
}

export type CentralRequest = ChatRequest | NoticeRequest;

/** Token qaysi botniki: `123456789:AA…` → `123456789`. Obuna va navbat shu bot bilan bog'lanadi. */
export function botIdOf(token: string | null | undefined): string | null {
  const id = token?.split(':', 1)[0] ?? '';
  return /^\d+$/.test(id) ? id : null;
}

/** Markaz javobidagi sozlamalar; umumiy bot ulanmagan bo'lsa — `null` (filial o'z eski boti bilan ishlaydi). */
export function centralFrom(config: NonNullable<CentralSync['config']>, branchId: string): CentralBot | null {
  if (!config.bot || !botIdOf(config.bot.token)) return null;
  return {
    token: config.bot.token,
    username: config.bot.username,
    language: config.language === 'ru' ? 'ru' : 'uz',
    eventMode: config.eventMode === 'first' ? 'first' : 'all',
    branchName: config.branchName,
    branchId,
    managers: config.managers.map(String),
  };
}

/** Bazadagi saqlangan nusxa; buzilgan bo'lsa — `null` (keyingi so'rovda markazdan qaytadan olinadi). */
export function parseCentral(value: string | null): CentralBot | null {
  if (!value) return null;
  try {
    const saved = JSON.parse(value) as CentralBot;
    return botIdOf(saved.token) && Array.isArray(saved.managers) ? saved : null;
  } catch {
    return null;
  }
}

/**
 * Xodimning shaxsiy havolasi. Umumiy botda filial ham yoziladi — markaz Start'ni qaysi filialga uzatishni shundan
 * biladi (Telegram chegarasi — 64 belgi: `S-` + `br_` + 16 + `-` + 16 — sig'adi).
 */
export function staffLink(username: string, staffToken: string, branchId: string | null): string {
  return `https://t.me/${username}?start=S-${branchId ? `${branchId}-` : ''}${staffToken}`;
}
