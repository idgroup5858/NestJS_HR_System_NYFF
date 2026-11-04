// Asia/Tashkent — doimiy UTC+5 (yozgi vaqt yo'q).
const OFFSET_MS = 5 * 60 * 60 * 1000;

const pad = (value: number) => String(value).padStart(2, '0');

/** Toshkent vaqtidagi `YYYY-MM-DDTHH:mm:ss` (offsetsiz). */
export function toLocalIsapiTime(date: Date): string {
  const local = new Date(date.getTime() + OFFSET_MS);
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`
  );
}

/** `YYYY-MM-DDTHH:mm:ss+05:00` — ISAPI qidiruvlari uchun. */
export function toIsapiTime(date: Date): string {
  return `${toLocalIsapiTime(date)}+05:00`;
}
