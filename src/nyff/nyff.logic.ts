/**
 * NYFF markaziga hodisa yuborish qoidalari — sof funksiyalar (testlar `nyff.logic.spec.ts` da).
 *
 * NYFF markazi (`https://fast.newyork24.uz`) kassir smenasini faqat terminaldan o'tganidan keyin ochadi / yopadi: "Kirish" —
 * 10 daqiqa ichida smena ochish, "Chiqish" — topshirish, oxirgi "Kirish" 16 soatgacha "kassir shu filialda". Shuning
 * uchun faqat terminalda bosilgan Kirish / Chiqish tugmasi bilan kelgan va yaqindagi hodisalar yuboriladi.
 */

/** Markazga ketadigan holatlar — terminalda bosilgan tugma (`AccessEvent.rawStatus`); tugmasiz hodisa ketmaydi. */
export const NYFF_STATUSES = ['checkIn', 'checkOut'] as const;
export type NyffStatus = (typeof NYFF_STATUSES)[number];

/** Shundan eski hodisa yuborilmaydi (navbatdagisi o'chiriladi): markaz qoidalari uchun foydasiz (10 daq / 16 soat). */
export const NYFF_MAX_AGE_MS = 24 * 3_600_000;

/** Bir so'rovda yuboriladigan hodisalar (markaz chegarasi — 200). */
export const NYFF_BATCH_SIZE = 200;

/** Navbatni tekshirish oralig'i (yangi hodisa — darhol). */
export const NYFF_TICK_MS = 10_000;

/**
 * Markazga "tirikman" (`GET /api/hr/ping`) — sozlangan bo'lsa ishga tushganda va har 5 daqiqada, hodisa bo'lmasa ham:
 * markaz admin panelida filial kartochkasida "HR: 3 daqiqa oldin" ko'rinadi, HR esa aloqa holatini biladi.
 */
export const NYFF_PING_MS = 5 * 60_000;

/** Tarmoq / server xatosidan keyin kutish: 10 s, 30 s, 1 daq, 2 daq, keyin har 5 daqiqada. */
export const NYFF_RETRY_DELAYS_MS = [10_000, 30_000, 60_000, 120_000, 300_000];

/** Markaz kalitni qabul qilmasa (401) — shuncha kutiladi (sozlama o'zgarsa — darhol). */
export const NYFF_UNAUTHORIZED_RETRY_MS = 300_000;

/** Filialning HR kaliti: `br_<filial id>.<maxfiy qism>` (NYFF admin panel → Filiallar → «HR kaliti»). */
export const NYFF_KEY_PATTERN = /^br_[A-Za-z0-9_]+\.[A-Za-z0-9_-]{16,}$/;

/** Markazga yuboriladigan hodisa — faqat shu to'rt maydon (rasm, ism, oylik va boshqalar yuborilmaydi). */
export interface NyffEventPayload {
  employeeNo: string;
  occurredAt: string;
  status: NyffStatus;
  device: string;
}

export function isNyffStatus(value: unknown): value is NyffStatus {
  return typeof value === 'string' && (NYFF_STATUSES as readonly string[]).includes(value);
}

/** Hodisa navbatga qo'yiladimi: terminalda Kirish / Chiqish bosilgan va oxirgi 24 soat ichida. */
export function isForwardable(event: { rawStatus: string | null; occurredAt: Date }, now: Date): boolean {
  return isNyffStatus(event.rawStatus) && now.getTime() - event.occurredAt.getTime() <= NYFF_MAX_AGE_MS;
}

/** [attempts] — shu paytgacha nechta urinish muvaffaqiyatsiz bo'lgan (1 dan). */
export function retryDelay(attempts: number): number {
  const index = Math.min(Math.max(attempts, 1), NYFF_RETRY_DELAYS_MS.length) - 1;
  return NYFF_RETRY_DELAYS_MS[index];
}

/**
 * Markaz javobi (HTTP status; `0` — tarmoq xatosi / javob yo'q):
 *  - `ok` — qabul qilindi, navbatdan o'chiriladi;
 *  - `unauthorized` — kalit noto'g'ri yoki yangilangan (401 / 403): 5 daqiqadan keyin qayta;
 *  - `rejected` — markaz to'plamni qabul qilmaydi (400 / 413 / 422): qayta yuborish befoyda — o'chiriladi;
 *  - `retry` — tarmoq, 5xx va boshqalar: kutib qayta.
 */
export type NyffOutcome = 'ok' | 'unauthorized' | 'rejected' | 'retry';

export function classifyStatus(status: number): NyffOutcome {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 400 || status === 413 || status === 422) return 'rejected';
  return 'retry';
}

/**
 * Aloqa xatosi holatda qanday ko'rinadi (`lastError`): `unauthorized` — kalit qabul qilinmadi, `network` — javob yo'q,
 * boshqasi — markaz xato kodi (`http_502`, `invalid_input`, …).
 */
export function connectionError(status: number, code: string): string {
  if (classifyStatus(status) === 'unauthorized') return 'unauthorized';
  if (status === 0) return 'network';
  return code;
}

/** Server manzili: `http(s)://host[:port][/yo'l]`, oxiridagi `/` siz; noto'g'ri bo'lsa — `null`. */
export function normalizeUrl(raw: string): string | null {
  const text = raw.trim();
  if (!/^https?:\/\//i.test(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (!url.hostname || url.username || url.password || url.search || url.hash) return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

/** Kalitning filial qismi (`br_…`). */
export function keyBranch(key: string | null | undefined): string | null {
  if (!key) return null;
  const dot = key.indexOf('.');
  return dot > 0 ? key.slice(0, dot) : null;
}

/** Ekranda kalit o'rniga: `br_3f2a9c1b.…a1b2` — maxfiy qismi (oxirgi 4 belgidan tashqari) ko'rsatilmaydi. */
export function keyHint(key: string | null | undefined): string | null {
  const branch = keyBranch(key);
  if (!key || !branch) return null;
  return `${branch}.…${key.slice(-4)}`;
}
