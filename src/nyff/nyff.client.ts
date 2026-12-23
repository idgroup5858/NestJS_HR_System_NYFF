import type { HrImportBody, HrSyncAnswer, HrSyncBody } from '../central/central.terms';
import type { CentralSync } from '../telegram/central-bot';
import type { NyffEventPayload } from './nyff.logic';

/** Javob kutish chegarasi — internet sekin yoki "yarim uzilgan" bo'lsa ham yuborish osilib qolmasin. */
const TIMEOUT_MS = 15_000;
/** Bir martalik ko'chirish — katta so'rov (yillik to'lovlar). */
const IMPORT_TIMEOUT_MS = 120_000;

/** Filial kaliti sarlavhasi (NYFF admin panel → Filiallar → «HR kaliti»). */
export const NYFF_KEY_HEADER = 'X-Hr-Key';

/** Markaz javob bermadi (`status: 0` — tarmoq) yoki xato qaytardi (`code` — markazning xato kodi). */
export class NyffError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`NYFF ${status} ${code}`);
  }
}

export interface NyffPingResult {
  branch: { id: string; name: string };
  /** markazning haqiqiy manzili: kiritilgani boshqasiga yo'naltirsa (`http` → `https`) — o'shanisi */
  url: string;
}

const PING_PATH = '/api/hr/ping';

export interface NyffPushResult {
  saved: number;
  ignored: number;
}

async function call<T>(url: string, key: string, path: string, init: { method?: string; body?: string; timeout?: number } = {}): Promise<T> {
  return (await request<T>(url, key, path, init)).body;
}

async function request<T>(
  url: string,
  key: string,
  path: string,
  init: { method?: string; body?: string; timeout?: number },
): Promise<{ body: T; finalUrl: string }> {
  let response: Response;
  try {
    response = await fetch(`${url}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        [NYFF_KEY_HEADER]: key,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body,
      signal: AbortSignal.timeout(init.timeout ?? TIMEOUT_MS),
    });
  } catch {
    throw new NyffError(0, 'network');
  }
  const body = (await response.json().catch(() => null)) as { code?: string } | null;
  if (!response.ok) throw new NyffError(response.status, body?.code ?? `http_${response.status}`);
  return { body: body as T, finalUrl: response.url };
}

/**
 * NYFF markazi bilan HTTP (Node `fetch`). `url` — `https://fast.newyork24.uz` (oxirida `/` siz), kalit — `X-Hr-Key`.
 * Shartnoma: NYFF `API.md` ("HR tizimi").
 */
export const nyffClient = {
  /**
   * Kalit to'g'rimi va qaysi filialniki. Manzil boshqasiga yo'naltirsa haqiqiysi qaytadi: `POST` so'rovlar yo'naltirishdan
   * o'tmaydi (brauzer qoidasi bilan `GET` ga aylanadi) — ular to'g'ridan-to'g'ri o'sha manzilga ketishi kerak.
   */
  ping: async (url: string, key: string): Promise<NyffPingResult> => {
    const { body, finalUrl } = await request<NyffPingResult>(url, key, PING_PATH, {});
    return { ...body, url: finalUrl.endsWith(PING_PATH) ? finalUrl.slice(0, -PING_PATH.length) : url };
  },

  /** Hodisalar (1..200 ta); markaz takrorni o'zi tashlaydi — qayta yuborish xavfsiz. */
  push: (url: string, key: string, events: NyffEventPayload[]) =>
    call<NyffPushResult>(url, key, '/api/hr/events', { method: 'POST', body: JSON.stringify({ events }) }),

  /** Umumiy HR boti: bajarilgan so'rovlar (`done`) → bot sozlamalari (o'zgargan bo'lsa) va yangi so'rovlar. */
  botSync: (url: string, key: string, body: { done: number[]; revision?: string }) =>
    call<CentralSync>(url, key, '/api/hr/bot/sync', { method: 'POST', body: JSON.stringify(body) }),

  /** HR davomat: xodimlar ro'yxati (o'zgarganda) va o'tishlar (0..500) → ish rejasi va ruxsatlar (o'zgarganda). */
  hrSync: (url: string, key: string, body: HrSyncBody) =>
    call<HrSyncAnswer>(url, key, '/api/hr/sync', { method: 'POST', body: JSON.stringify(body) }),

  /** Shu yerda yuritilgan oylik ma'lumotlarini bir marta ko'chirish; `imported: false` — oldin ko'chirilgan. */
  hrImport: (url: string, key: string, body: HrImportBody) =>
    call<{ imported: boolean }>(url, key, '/api/hr/import', { method: 'POST', body: JSON.stringify(body), timeout: IMPORT_TIMEOUT_MS }),
};
