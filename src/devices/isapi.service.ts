import { HttpStatus, Injectable } from '@nestjs/common';
import { appError } from '../common/errors';
import { lanAddresses } from '../common/network';
import { IsapiClient, IsapiError, localAddressFor, type IsapiTarget } from '../isapi';
import type { Device } from './device.entity';

/**
 * Qurilma bo'yicha bitta ISAPI klient (Digest challenge keshlanadi) va navbat:
 * terminalga bir vaqtda bitta so'rov yuboriladi — Hikvision parallel so'rovlarni yoqtirmaydi.
 */
@Injectable()
export class IsapiService {
  private readonly clients = new Map<number, { key: string; client: IsapiClient }>();
  private readonly queues = new Map<number, Promise<unknown>>();

  client(device: Pick<Device, 'id' | 'ip' | 'port' | 'useHttps' | 'username' | 'password'>): IsapiClient {
    const key = [device.ip, device.port, device.useHttps, device.username, device.password].join('|');
    const cached = this.clients.get(device.id);
    if (cached?.key === key) return cached.client;
    const client = new IsapiClient(toTarget(device));
    this.clients.set(device.id, { key, client });
    return client;
  }

  forget(deviceId: number) {
    this.clients.delete(deviceId);
  }

  /** `fn` ni shu qurilma navbatida bajaradi. */
  run<T>(device: Device, fn: (client: IsapiClient) => Promise<T>): Promise<T> {
    const previous = this.queues.get(device.id) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(() => fn(this.client(device)));
    this.queues.set(device.id, next);
    void next.finally(() => {
      if (this.queues.get(device.id) === next) this.queues.delete(device.id);
    }).catch(() => undefined);
    return next;
  }

  /** Terminal hodisalarni yuboradigan server manzili — shu qurilmaga yo'naltirilgan tarmoq kartasi IP'si. */
  async serverAddressFor(device: Pick<Device, 'ip'>): Promise<string | null> {
    const routed = await localAddressFor(device.ip);
    if (routed && routed !== '0.0.0.0') return routed;
    return lanAddresses()[0] ?? null;
  }
}

export function toTarget(device: Pick<Device, 'ip' | 'port' | 'useHttps' | 'username' | 'password'>): IsapiTarget {
  return {
    ip: device.ip,
    port: device.port,
    useHttps: device.useHttps,
    username: device.username,
    password: device.password,
  };
}

/** ISAPI xatosini qisqa matnga aylantiradi (qurilma `lastError` va UI uchun). */
export function describeIsapiError(error: unknown): string {
  if (error instanceof IsapiError) {
    switch (error.kind) {
      case 'unreachable':
        return "Qurilmaga ulanib bo'lmadi";
      case 'timeout':
        return 'Qurilma javob bermadi (vaqt tugadi)';
      case 'auth':
        return "Qurilma login yoki paroli noto'g'ri";
      default:
        return error.message.slice(0, 480);
    }
  }
  return error instanceof Error ? error.message.slice(0, 480) : String(error);
}

/** ISAPI xatosini API xatosiga aylantiradi. */
export function toHttpError(error: unknown) {
  if (error instanceof IsapiError) {
    if (error.kind === 'auth') return appError(HttpStatus.BAD_GATEWAY, 'DEVICE_AUTH_FAILED', describeIsapiError(error));
    if (error.kind === 'unreachable' || error.kind === 'timeout') {
      return appError(HttpStatus.BAD_GATEWAY, 'DEVICE_UNREACHABLE', describeIsapiError(error));
    }
    return appError(HttpStatus.BAD_GATEWAY, 'DEVICE_ERROR', describeIsapiError(error));
  }
  return error;
}
