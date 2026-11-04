import {
  classifyStatus,
  connectionError,
  isForwardable,
  keyBranch,
  keyHint,
  normalizeUrl,
  NYFF_KEY_PATTERN,
  NYFF_MAX_AGE_MS,
  NYFF_RETRY_DELAYS_MS,
  retryDelay,
} from './nyff.logic';

const NOW = new Date('2026-11-04T10:00:00+05:00');
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe('isForwardable — navbatga qo`yiladigan hodisa', () => {
  it('terminalda Kirish / Chiqish bosilgan — yuboriladi', () => {
    expect(isForwardable({ rawStatus: 'checkIn', occurredAt: ago(60_000) }, NOW)).toBe(true);
    expect(isForwardable({ rawStatus: 'checkOut', occurredAt: ago(60_000) }, NOW)).toBe(true);
  });

  it('tugmasiz, tushlik va qo`shimcha ish — yuborilmaydi', () => {
    for (const rawStatus of [null, 'breakOut', 'breakIn', 'overtimeIn', 'overtimeOut', 'other']) {
      expect(isForwardable({ rawStatus, occurredAt: ago(60_000) }, NOW)).toBe(false);
    }
  });

  it('24 soatdan eski — yuborilmaydi (chegarada — yuboriladi)', () => {
    expect(isForwardable({ rawStatus: 'checkIn', occurredAt: ago(NYFF_MAX_AGE_MS) }, NOW)).toBe(true);
    expect(isForwardable({ rawStatus: 'checkIn', occurredAt: ago(NYFF_MAX_AGE_MS + 1) }, NOW)).toBe(false);
  });

  it('terminal soati oldinda (kelajakdagi vaqt) — yuboriladi, markaz o`zi to`g`rilaydi', () => {
    expect(isForwardable({ rawStatus: 'checkIn', occurredAt: new Date(NOW.getTime() + 120_000) }, NOW)).toBe(true);
  });
});

describe('retryDelay — kutish', () => {
  it('10 s, 30 s, 1 daq, 2 daq, keyin doim 5 daq', () => {
    expect([1, 2, 3, 4, 5, 6, 50].map(retryDelay)).toEqual([10_000, 30_000, 60_000, 120_000, 300_000, 300_000, 300_000]);
    expect(retryDelay(0)).toBe(NYFF_RETRY_DELAYS_MS[0]);
  });
});

describe('classifyStatus — markaz javobi', () => {
  it('2xx — qabul qilindi', () => {
    expect(classifyStatus(200)).toBe('ok');
    expect(classifyStatus(204)).toBe('ok');
  });

  it('401 / 403 — kalit', () => {
    expect(classifyStatus(401)).toBe('unauthorized');
    expect(classifyStatus(403)).toBe('unauthorized');
  });

  it('400 / 413 / 422 — to`plam rad etildi (o`chiriladi)', () => {
    expect(classifyStatus(400)).toBe('rejected');
    expect(classifyStatus(413)).toBe('rejected');
    expect(classifyStatus(422)).toBe('rejected');
  });

  it('tarmoq, 5xx, 404, 429 — qayta urinish', () => {
    for (const status of [0, 404, 429, 500, 502, 503]) expect(classifyStatus(status)).toBe('retry');
  });
});

describe('connectionError — holatdagi xato', () => {
  it('401 / 403 — unauthorized, tarmoq — network, boshqasi — markaz kodi', () => {
    expect(connectionError(401, 'unauthorized')).toBe('unauthorized');
    expect(connectionError(403, 'forbidden')).toBe('unauthorized');
    expect(connectionError(0, 'network')).toBe('network');
    expect(connectionError(502, 'http_502')).toBe('http_502');
    expect(connectionError(400, 'invalid_input')).toBe('invalid_input');
  });
});

describe('normalizeUrl — server manzili', () => {
  it('oxiridagi / olib tashlanadi, port va yo`l saqlanadi', () => {
    expect(normalizeUrl(' https://newyork24.uz/ ')).toBe('https://newyork24.uz');
    expect(normalizeUrl('http://192.168.1.10:3000')).toBe('http://192.168.1.10:3000');
    expect(normalizeUrl('https://example.com/nyff//')).toBe('https://example.com/nyff');
    expect(normalizeUrl('HTTPS://NewYork24.uz')).toBe('https://newyork24.uz');
  });

  it('noto`g`ri manzil — null', () => {
    for (const raw of ['', 'newyork24.uz', 'ftp://newyork24.uz', 'https://', 'https://a.uz?x=1', 'https://a.uz/#x', 'https://u:p@a.uz']) {
      expect(normalizeUrl(raw)).toBeNull();
    }
  });
});

describe('HR kaliti', () => {
  const key = 'br_3f2a9c1b7e4d8a05.AbCdEfGhIjKlMnOpQrStUvWx_-12';

  it('shakli', () => {
    expect(NYFF_KEY_PATTERN.test(key)).toBe(true);
    expect(NYFF_KEY_PATTERN.test('br_x.short')).toBe(false);
    expect(NYFF_KEY_PATTERN.test('3f2a.AbCdEfGhIjKlMnOpQr')).toBe(false);
    expect(NYFF_KEY_PATTERN.test(`${key} `)).toBe(false);
  });

  it('filial qismi va ekrandagi ko`rinishi — maxfiy qism chiqmaydi', () => {
    expect(keyBranch(key)).toBe('br_3f2a9c1b7e4d8a05');
    expect(keyBranch(null)).toBeNull();
    expect(keyHint(key)).toBe('br_3f2a9c1b7e4d8a05.…_-12');
    expect(keyHint(key)).not.toContain('AbCd');
    expect(keyHint(null)).toBeNull();
  });
});
