import { networkInterfaces } from 'node:os';

/** Oddiy lokal tarmoq diapazonlari birinchi — VPN adapterlari (masalan Radmin 26.x) oxirida. */
function rank(ip: string): number {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  const [a, b] = ip.split('.').map(Number);
  if (a === 172 && b >= 16 && b <= 31) return 2;
  return 3;
}

/** Kompyuterning IPv4 LAN manzillari (loopback'siz), eng ehtimollisi birinchi. */
export function lanAddresses(): string[] {
  const addresses: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const address of list ?? []) {
      if (address.family === 'IPv4' && !address.internal) addresses.push(address.address);
    }
  }
  return addresses.sort((a, b) => rank(a) - rank(b));
}
