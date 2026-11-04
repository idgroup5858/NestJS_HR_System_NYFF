/**
 * Terminal push so'rovini tahlil qiladi. Hikvision turli ko'rinishda yuboradi:
 * multipart (`AccessControllerEvent` / `event_log` maydonida JSON + rasm fayli), xom JSON yoki XML.
 */
export interface IncomingEvent {
  serialNo: number;
  time: string | null;
  employeeNo: string;
  name: string | null;
  attendanceStatus: string | null;
  label: string | null;
  pictureURL: string | null;
  ipAddress: string | null;
  macAddress: string | null;
}

type Json = Record<string, unknown>;

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : typeof value === 'number' ? String(value) : null;

function tryJson(value: unknown): Json | null {
  if (value && typeof value === 'object' && !Buffer.isBuffer(value)) return value as Json;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text.startsWith('{')) return null;
  try {
    return JSON.parse(text) as Json;
  } catch {
    return null;
  }
}

function xmlTag(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}>([^<]*)</${tag}>`, 'i').exec(xml);
  return match ? match[1].trim() || null : null;
}

function fromJson(root: Json): IncomingEvent | null {
  if (str(root.eventType)?.toLowerCase() === 'heartbeat') return null;
  const event = (tryJson(root.AccessControllerEvent) ?? root) as Json;
  const employeeNo = str(event.employeeNoString) ?? str(event.employeeNo);
  if (!employeeNo) return null;
  // Faqat muvaffaqiyatli tasdiqlash hodisalari (major 5)
  const major = event.majorEventType ?? event.major;
  if (major !== undefined && Number(major) !== 5) return null;
  return {
    serialNo: Number(event.serialNo ?? 0) || 0,
    time: str(root.dateTime) ?? str(event.time),
    employeeNo,
    name: str(event.name),
    attendanceStatus: str(event.attendanceStatus),
    label: str(event.label),
    pictureURL: str(event.pictureURL),
    ipAddress: str(root.ipAddress),
    macAddress: str(root.macAddress),
  };
}

function fromXml(xml: string): IncomingEvent | null {
  const employeeNo = xmlTag(xml, 'employeeNoString') ?? xmlTag(xml, 'employeeNo');
  if (!employeeNo) return null;
  const major = xmlTag(xml, 'majorEventType');
  if (major && Number(major) !== 5) return null;
  return {
    serialNo: Number(xmlTag(xml, 'serialNo') ?? 0) || 0,
    time: xmlTag(xml, 'dateTime'),
    employeeNo,
    name: xmlTag(xml, 'name'),
    attendanceStatus: xmlTag(xml, 'attendanceStatus'),
    label: xmlTag(xml, 'label'),
    pictureURL: xmlTag(xml, 'pictureURL'),
    ipAddress: xmlTag(xml, 'ipAddress'),
    macAddress: xmlTag(xml, 'macAddress'),
  };
}

export function parsePush(body: unknown): IncomingEvent | null {
  if (typeof body === 'string') {
    const json = tryJson(body);
    if (json) return fromJson(json);
    return body.includes('<') ? fromXml(body) : null;
  }
  if (!body || typeof body !== 'object') return null;
  const fields = body as Json;
  // Multipart: hodisa JSON matni alohida maydonda keladi
  for (const key of ['AccessControllerEvent', 'event_log', 'EventNotificationAlert']) {
    const nested = tryJson(fields[key]);
    if (nested) return fromJson(nested);
    if (typeof fields[key] === 'string' && (fields[key] as string).includes('<')) return fromXml(fields[key] as string);
  }
  if ('AccessControllerEvent' in fields || 'employeeNoString' in fields) return fromJson(fields);
  // Noma'lum maydon nomi — JSON bo'lgan birinchisini sinab ko'ramiz
  for (const value of Object.values(fields)) {
    const nested = tryJson(value);
    if (nested && ('AccessControllerEvent' in nested || 'employeeNoString' in nested)) return fromJson(nested);
  }
  return null;
}

/** Push bilan kelgan rasm (odatda `Picture` maydoni). */
export function pickPicture(files: Express.Multer.File[] | undefined): Buffer | null {
  if (!files?.length) return null;
  const image =
    files.find((f) => f.mimetype?.startsWith('image/')) ?? files.find((f) => /\.(jpe?g|png)$/i.test(f.originalname ?? ''));
  return image?.buffer?.length ? image.buffer : null;
}
