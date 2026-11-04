import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeviceSyncService } from '../devices/device-sync.service';
import { Device } from '../devices/device.entity';
import { DevicesService } from '../devices/devices.service';
import { describeIsapiError, IsapiService } from '../devices/isapi.service';
import { EventsService } from './events.service';

const MINUTE = 60_000;

/**
 * Qurilmalarni kuzatadi:
 *  - har daqiqada holat (`deviceInfo`); offline → online bo'lganda: soat, tugmalar, hodisa manzili,
 *    o'tkazib yuborilgan hodisalarni tortish, kutilayotgan xodimlarni yuborish;
 *  - har 5 daqiqada hodisalarni sinxronlash (push yetib kelmagan holatlar uchun);
 *  - backend ishga tushganda hammasi bir marta — kompyuter o'chiq paytdagi hodisalar shu yerda olinadi.
 */
@Injectable()
export class DeviceMonitorService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DeviceMonitorService.name);
  private readonly busy = new Set<number>();

  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    private readonly devicesService: DevicesService,
    private readonly isapi: IsapiService,
    private readonly staffSync: DeviceSyncService,
    private readonly events: EventsService,
  ) {}

  onApplicationBootstrap() {
    // Server portni tinglay boshlaganidan keyin (terminal hodisa manzilini darhol ishlatishi mumkin)
    // Hamma qurilma oflayn deb belgilanadi — birinchi tekshiruvda onlayn bo'lganlar to'liq sozlanadi va sinxronlanadi
    setTimeout(() => {
      void this.devices
        .createQueryBuilder()
        .update()
        .set({ online: false })
        .execute()
        .then(() => this.heartbeat())
        .catch((error) => this.logger.error((error as Error).message));
    }, 3000);
  }

  @Interval(MINUTE)
  async heartbeat() {
    const devices = await this.devices.find();
    await Promise.all(devices.map((device) => this.exclusive(device, () => this.check(device))));
  }

  @Interval(5 * MINUTE)
  async periodicSync() {
    const devices = await this.devices.findBy({ online: true });
    for (const device of devices) {
      await this.exclusive(device, async () => {
        await this.syncEvents(device);
        await this.staffSync.processDevice(device);
      });
    }
  }

  /** Qo'lda sinxronlash (UI tugmasi). */
  async syncNow(deviceId: number) {
    const device = await this.devicesService.findOne(deviceId);
    return { imported: await this.syncEvents(device, true) };
  }

  private async check(device: Device) {
    const wasOnline = device.online;
    try {
      const info = await this.isapi.run(device, (client) => client.getDeviceInfo());
      await this.devices.update(device.id, {
        online: true,
        lastSeenAt: new Date(),
        model: info.model ?? device.model,
        serialNo: info.serialNo ?? device.serialNo,
      });
      device.online = true;
      if (!wasOnline) {
        this.logger.log(`${device.name} (${device.ip}) onlayn`);
        await this.devicesService.apply(device);
        await this.syncEvents(device);
        await this.staffSync.processDevice(device);
      } else if (!device.lastTimeSetAt || Date.now() - device.lastTimeSetAt.getTime() > 6 * 60 * MINUTE) {
        await this.isapi.run(device, (client) => client.setTime());
        await this.devices.update(device.id, { lastTimeSetAt: new Date() });
      }
    } catch (error) {
      if (wasOnline) this.logger.warn(`${device.name} (${device.ip}) oflayn: ${describeIsapiError(error)}`);
      await this.devices.update(device.id, { online: false, lastError: describeIsapiError(error) });
    }
  }

  /**
   * Terminal jurnalidan `lastSyncAt − 2 daqiqa` dan hozirgacha hodisalarni tortadi. Dublikatlar tashlanadi,
   * yangilari uchun rasm va Telegram xabari (vaqt tartibida).
   */
  private async syncEvents(device: Device, throwOnError = false): Promise<number> {
    const startedAt = new Date();
    const from = new Date((device.lastSyncAt ?? startedAt).getTime() - 2 * MINUTE);
    try {
      const found = await this.isapi.run(device, (client) => client.searchEvents(from, new Date(startedAt.getTime() + MINUTE)));
      found.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
      let imported = 0;
      for (const item of found) {
        const event = await this.events.ingest(
          device,
          {
            serialNo: item.serialNo,
            time: item.time,
            employeeNo: item.employeeNo,
            name: item.name,
            attendanceStatus: item.attendanceStatus,
            label: item.label,
            pictureURL: item.pictureURL,
            ipAddress: device.ip,
            macAddress: null,
          },
          'sync',
        );
        if (event) {
          imported++;
          await this.events.afterIngest(device, event, null);
        }
      }
      await this.devices.update(device.id, { lastSyncAt: startedAt });
      device.lastSyncAt = startedAt;
      if (imported) this.logger.log(`${device.name}: terminaldan ${imported} ta hodisa olindi`);
      return imported;
    } catch (error) {
      this.logger.warn(`${device.name}: hodisalarni olishda xato — ${describeIsapiError(error)}`);
      if (throwOnError) throw error;
      return 0;
    }
  }

  /** Bir qurilmada bir vaqtda bitta kuzatuv ishi. */
  private async exclusive(device: Device, fn: () => Promise<void>) {
    if (this.busy.has(device.id)) return;
    this.busy.add(device.id);
    try {
      await fn();
    } catch (error) {
      this.logger.warn(`${device.name}: ${(error as Error).message}`);
    } finally {
      this.busy.delete(device.id);
    }
  }
}
