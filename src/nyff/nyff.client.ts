import type { NyffEventPayload } from './nyff.logic';

/** Javob kutish chegarasi — internet sekin yoki "yarim uzilgan" bo'lsa ham yuborish osilib qolmasin. */
const TIMEOUT_MS = 15_000;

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
}

export interface NyffPushResult {
  saved: number;
  ignored: number;
}

async function call<T>(url: string, key: string, path: string, init: { method?: string; body?: string } = {}): Promise<T> {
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
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new NyffError(0, 'network');
  }
  const body = (await response.json().catch(() => null)) as { code?: string } | null;
  if (!response.ok) throw new NyffError(response.status, body?.code ?? `http_${response.status}`);
  return body as T;
}

/**
 * NYFF markazi bilan HTTP (Node `fetch`). `url` — `https://newyork24.uz` (oxirida `/` siz), kalit — `X-Hr-Key`.
 * Shartnoma: NYFF `API.md` ("HR tizimi").
 */
export const nyffClient = {
  /** Kalit to'g'rimi va qaysi filialniki. */
  ping: (url: string, key: string) => call<NyffPingResult>(url, key, '/api/hr/ping'),

  /** Hodisalar (1..200 ta); markaz takrorni o'zi tashlaydi — qayta yuborish xavfsiz. */
  push: (url: string, key: string, events: NyffEventPayload[]) =>
    call<NyffPushResult>(url, key, '/api/hr/events', { method: 'POST', body: JSON.stringify({ events }) }),
};
