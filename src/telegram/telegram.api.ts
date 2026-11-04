/** Telegram Bot API ustidan yupqa qatlam (Node 24 `fetch`). */
export class TelegramApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }
}

interface ApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: { retry_after?: number };
}

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: { chat: { id: number }; from?: TelegramUser; text?: string };
}

export async function callTelegram<T>(
  token: string,
  method: string,
  body?: Record<string, unknown> | FormData,
  signal?: AbortSignal,
): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    // TELEGRAM_API_URL — faqat test (soxta Telegram server) yoki proksi uchun
    const base = process.env.TELEGRAM_API_URL || 'https://api.telegram.org';
    response = await fetch(`${base}/bot${token}/${method}`, {
      method: 'POST',
      headers: isForm || !body ? undefined : { 'Content-Type': 'application/json' },
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new TelegramApiError(`Telegramga ulanib bo'lmadi: ${(error as Error).message}`, 0);
  }
  const data = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!data?.ok) {
    throw new TelegramApiError(
      data?.description ?? `HTTP ${response.status}`,
      data?.error_code ?? response.status,
      data?.parameters?.retry_after ?? null,
    );
  }
  return data.result as T;
}

export function sendText(token: string, chatId: string, text: string) {
  return callTelegram(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
}

export function sendPhoto(token: string, chatId: string, photo: Buffer, caption: string) {
  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('caption', caption);
  form.append('parse_mode', 'HTML');
  form.append('photo', new Blob([new Uint8Array(photo)], { type: 'image/jpeg' }), 'photo.jpg');
  return callTelegram(token, 'sendPhoto', form);
}

/** HTML parse_mode uchun matnni xavfsiz qiladi. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
