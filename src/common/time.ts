/**
 * Vaqt yordamchilari. Tizim faqat Toshkent vaqtida ishlaydi (UTC+5, yozgi vaqt yo'q),
 * shuning uchun Intl o'rniga qat'iy siljish ishlatiladi — tez va bir xil natija beradi.
 */
export const TZ_OFFSET_MINUTES = 300;
const OFFSET_MS = TZ_OFFSET_MINUTES * 60_000;
const DAY_MS = 86_400_000;

const pad = (value: number) => String(value).padStart(2, '0');

/** Date → Toshkent bo'yicha 'YYYY-MM-DD'. */
export function localDate(date: Date): string {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

/** Date → Toshkent bo'yicha 'HH:MM:SS'. */
export function localTime(date: Date): string {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  return `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`;
}

export function today(): string {
  return localDate(new Date());
}

/** 'YYYY-MM-DD' + 'HH:MM[:SS]' (Toshkent) → Date. */
export function toDate(date: string, time = '00:00:00'): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh = 0, mm = 0, ss = 0] = time.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm, ss) - OFFSET_MS);
}

/**
 * Qurilmadan kelgan vaqt matni → Date. Siljish ko'rsatilmagan bo'lsa Toshkent vaqti deb olinadi.
 * Noto'g'ri qiymatda null.
 */
export function parseDeviceTime(value: string | null | undefined): Date | null {
  if (!value) return null;
  const text = value.trim();
  const hasZone = /([+-]\d{2}:?\d{2}|Z)$/i.test(text);
  const parsed = new Date(hasZone ? text : `${text.replace(' ', 'T')}+05:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

/** ISO hafta kuni: 1 — Dushanba … 7 — Yakshanba. */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
}

/** [from, to] oralig'idagi barcha sanalar (ikkalasi ham kiradi). */
export function dateRange(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let current = from; current <= to; current = addDays(current, 1)) dates.push(current);
  return dates;
}

/** 'YYYY-MM' → oyning birinchi va oxirgi kuni. */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}

export function currentMonth(): string {
  return today().slice(0, 7);
}

/** 'HH:MM[:SS]' → kun boshidan soniyalar. */
export function timeToSeconds(time: string): number {
  const [hh = 0, mm = 0, ss = 0] = time.split(':').map(Number);
  return hh * 3600 + mm * 60 + ss;
}

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_PATTERN = /^\d{4}-\d{2}$/;
export const HHMM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
