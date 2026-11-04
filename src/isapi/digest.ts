import { createHash, randomBytes } from 'node:crypto';

export interface DigestChallenge {
  scheme: 'digest';
  realm: string;
  nonce: string;
  qop: string | null;
  opaque: string | null;
  algorithm: string;
  stale: boolean;
  nc: number;
}

export interface BasicChallenge {
  scheme: 'basic';
}

export type AuthChallenge = DigestChallenge | BasicChallenge;

const md5 = (value: string) => createHash('md5').update(value).digest('hex');

/** `key="value", key=value` parametrlari (birinchi uchragani olinadi). */
function parseParams(text: string): Record<string, string> {
  const params: Record<string, string> = {};
  const re = /([a-zA-Z0-9_-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]*))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const key = match[1].toLowerCase();
    if (!(key in params)) params[key] = match[2] !== undefined ? match[2].replace(/\\(.)/g, '$1') : match[3];
  }
  return params;
}

/** Barcha `WWW-Authenticate` sarlavhalaridan eng yaxshisini tanlaydi: Digest > Basic. */
export function pickChallenge(values: string[]): AuthChallenge | null {
  let basic = false;
  for (const value of values) {
    const digestAt = value.search(/digest\s/i);
    if (digestAt >= 0) {
      const rest = value.slice(digestAt + 'digest'.length);
      // Bir sarlavhada keyin Basic kelsa, uning parametrlarini olmaymiz.
      const basicAt = rest.search(/,\s*basic\s/i);
      const params = parseParams(basicAt >= 0 ? rest.slice(0, basicAt) : rest);
      if (params.nonce) {
        const qop = params.qop
          ? (params.qop
              .split(',')
              .map((item) => item.trim())
              .find((item) => item.toLowerCase() === 'auth') ?? null)
          : null;
        return {
          scheme: 'digest',
          realm: params.realm ?? '',
          nonce: params.nonce,
          qop,
          opaque: params.opaque ?? null,
          algorithm: params.algorithm ?? 'MD5',
          stale: /^true$/i.test(params.stale ?? ''),
          nc: 0,
        };
      }
    }
    if (/(^|,|\s)basic(\s|$)/i.test(value)) basic = true;
  }
  return basic ? { scheme: 'basic' } : null;
}

export function basicHeader(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

/** Digest `Authorization` sarlavhasi; har chaqiruvda `nc` oshadi. */
export function digestHeader(
  challenge: DigestChallenge,
  username: string,
  password: string,
  method: string,
  uri: string,
): string {
  challenge.nc += 1;
  const nc = challenge.nc.toString(16).padStart(8, '0');
  const cnonce = randomBytes(8).toString('hex');
  const algorithm = challenge.algorithm || 'MD5';

  let ha1 = md5(`${username}:${challenge.realm}:${password}`);
  if (/-sess$/i.test(algorithm)) ha1 = md5(`${ha1}:${challenge.nonce}:${cnonce}`);
  const ha2 = md5(`${method}:${uri}`);
  const response = challenge.qop
    ? md5(`${ha1}:${challenge.nonce}:${nc}:${cnonce}:${challenge.qop}:${ha2}`)
    : md5(`${ha1}:${challenge.nonce}:${ha2}`);

  const parts = [
    `username="${username}"`,
    `realm="${challenge.realm}"`,
    `nonce="${challenge.nonce}"`,
    `uri="${uri}"`,
    `algorithm=${algorithm}`,
    `response="${response}"`,
  ];
  if (challenge.qop) parts.push(`qop=${challenge.qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  if (challenge.opaque !== null) parts.push(`opaque="${challenge.opaque}"`);
  return `Digest ${parts.join(', ')}`;
}
