import type { AttendanceStatus } from '../common/enums';

/**
 * Kelib-ketish xabarlari (Telegram sahifasi, `telegram.eventMode`):
 *  - `all` — har bir hodisa (Kirish, Chiqish, tushlik, qo'shimcha ish);
 *  - `check` — faqat Kirish va Chiqish (tushlik va qo'shimcha ish yuborilmaydi);
 *  - `daily` — kuniga bir marta Kirish va Chiqish: xodimning shu kundagi birinchi Kirishi va birinchi Chiqishi (kuniga
 *    ko'pi bilan 2 xabar), keyingilari, tushlik va qo'shimcha ish yuborilmaydi.
 * Tugma rejimidagi terminalda tugma bosilmagan hodisa hech qaysi rejimda yuborilmaydi (`isIgnoredEvent`).
 * To'lov va ruxsat xabarlariga ta'sir qilmaydi.
 */
export const EVENT_MODES = ['all', 'check', 'daily'] as const;
export type EventMode = (typeof EVENT_MODES)[number];

/**
 * Bazadagi qiymat → rejim. Eski versiyadagi `first` ("faqat kunning birinchi hodisasi" — Chiqish umuman kelmasdi)
 * `check` ga o'tadi: uni tanlagan foydalanuvchi Kirish va Chiqishni kutgan.
 */
export function parseEventMode(value: string | null | undefined): EventMode {
  if (value === 'daily') return 'daily';
  return value === 'check' || value === 'first' ? 'check' : 'all';
}

/**
 * Hodisa turi shu rejimda Telegramga yuboriladimi ([status] — samarali holat). `daily` da bundan tashqari shu kuni
 * shu tugma birinchi marta bosilgan bo'lishi kerak — buni `TelegramNotifier` bazadan tekshiradi.
 */
export function shouldNotifyEvent(mode: EventMode, status: AttendanceStatus): boolean {
  return mode === 'all' || status === 'checkIn' || status === 'checkOut';
}
