// Minimal XML yordamchilari: ISAPI javoblari sodda, xml2js shart emas.

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

export function decodeXml(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos);/g, (entity) => ENTITIES[entity] ?? entity);
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Birinchi `<tag>...</tag>` ichidagi matn (namespace prefiksi e'tiborga olinmaydi). */
export function xmlTag(xml: string, tag: string): string | null {
  const match = new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, 'i').exec(xml);
  if (!match) return null;
  const value = decodeXml(match[1].trim());
  return value === '' ? null : value;
}

export function looksLikeXml(text: string): boolean {
  return /^\s*</.test(text);
}

export interface ResponseStatusInfo {
  statusCode: number;
  statusString: string | null;
  subStatusCode: string | null;
  errorMsg: string | null;
}

/** XML `<ResponseStatus>` bo'lsa uni o'qiydi, aks holda null. */
export function xmlResponseStatus(xml: string): ResponseStatusInfo | null {
  if (!/<(?:[\w-]+:)?ResponseStatus[\s>]/i.test(xml)) return null;
  const code = Number(xmlTag(xml, 'statusCode'));
  return {
    statusCode: Number.isFinite(code) ? code : 0,
    statusString: xmlTag(xml, 'statusString'),
    subStatusCode: xmlTag(xml, 'subStatusCode'),
    errorMsg: xmlTag(xml, 'errorMsg') ?? xmlTag(xml, 'description'),
  };
}
