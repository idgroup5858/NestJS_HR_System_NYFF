import { createSocket } from 'node:dgram';

/**
 * Shu IP ga qaysi lokal interfeys orqali chiqilishini aniqlaydi (bir nechta tarmoq kartasi bo'lsa ham to'g'ri).
 * UDP `connect` paket yubormaydi — faqat marshrut tanlanadi.
 */
export function localAddressFor(ip: string, timeoutMs = 2000): Promise<string | null> {
  return new Promise((resolve) => {
    let done = false;
    const socket = createSocket('udp4');
    const finish = (value: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
        // allaqachon yopilgan
      }
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    socket.on('error', () => finish(null));
    try {
      socket.connect(9, ip, () => {
        try {
          const address = socket.address().address;
          finish(address && address !== '0.0.0.0' ? address : null);
        } catch {
          finish(null);
        }
      });
    } catch {
      finish(null);
    }
  });
}
