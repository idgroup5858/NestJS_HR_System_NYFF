import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { appError, notFound } from '../common/errors';
import type { StepResult } from '../isapi';
import { DeviceSyncService } from './device-sync.service';
import { CreateDeviceDto, DeviceConnectionDto, UpdateDeviceDto } from './device.dto';
import { Device } from './device.entity';
import { describeIsapiError, IsapiService, toHttpError } from './isapi.service';
import { IsapiClient } from '../isapi';

/** Terminal hodisalarni shu yo'lga yuboradi (backend `api` prefiksi bilan). */
export const DEVICE_EVENTS_PATH = '/api/device-events';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    private readonly isapi: IsapiService,
    private readonly sync: DeviceSyncService,
  ) {}

  async findAll() {
    const [devices, pending] = await Promise.all([this.devices.find({ order: { id: 'ASC' } }), this.sync.pendingCounts()]);
    return devices.map((device) => this.toDto(device, pending.get(device.id) ?? 0));
  }

  async findOne(id: number): Promise<Device> {
    const device = await this.devices.findOneBy({ id });
    if (!device) throw notFound('Qurilma topilmadi');
    return device;
  }

  async view(id: number) {
    const device = await this.findOne(id);
    return this.toDto(device, (await this.sync.pendingCounts()).get(id) ?? 0);
  }

  /** Saqlashdan oldin ulanishni tekshirish. */
  async test(dto: DeviceConnectionDto) {
    const client = new IsapiClient({
      ip: dto.ip,
      port: dto.port ?? 80,
      useHttps: dto.useHttps ?? false,
      username: dto.username,
      password: dto.password,
    });
    try {
      const info = await client.getDeviceInfo();
      return { ok: true, model: info.model, serialNo: info.serialNo, firmware: info.firmware };
    } catch (error) {
      throw toHttpError(error);
    }
  }

  async create(dto: CreateDeviceDto) {
    await this.ensureIpFree(dto.ip);
    const device = await this.devices.save(
      this.devices.create({
        ...dto,
        port: dto.port ?? 80,
        useHttps: dto.useHttps ?? false,
        // Terminaldagi eski hodisalar import qilinmaydi — faqat qo'shilgan paytdan boshlab
        lastSyncAt: new Date(),
      }),
    );
    await this.sync.queueAllForDevice(device.id);
    await this.connect(device);
    return this.view(device.id);
  }

  async update(id: number, dto: UpdateDeviceDto) {
    const device = await this.findOne(id);
    if (dto.ip && dto.ip !== device.ip) await this.ensureIpFree(dto.ip, id);

    const { password, ...rest } = dto;
    const connectionChanged =
      (dto.ip !== undefined && dto.ip !== device.ip) ||
      (dto.port !== undefined && dto.port !== device.port) ||
      (dto.useHttps !== undefined && dto.useHttps !== device.useHttps) ||
      (dto.username !== undefined && dto.username !== device.username) ||
      Boolean(password);
    const buttonsChanged =
      (dto.checkEnabled !== undefined && dto.checkEnabled !== device.checkEnabled) ||
      (dto.breakEnabled !== undefined && dto.breakEnabled !== device.breakEnabled) ||
      (dto.overtimeEnabled !== undefined && dto.overtimeEnabled !== device.overtimeEnabled);

    Object.assign(device, rest);
    // Bo'sh parol — o'zgarmaydi
    if (password) device.password = password;
    await this.devices.save(device);

    if (connectionChanged) {
      this.isapi.forget(device.id);
      await this.connect(device);
    } else if (buttonsChanged && device.online) {
      const steps = await this.isapi.run(device, (client) => client.configureAttendance(this.flags(device)));
      const failed = steps.find((step) => !step.ok);
      await this.devices.update(device.id, { lastError: failed ? `${failed.name}: ${failed.error}` : null });
    }
    return this.view(id);
  }

  async remove(id: number) {
    const device = await this.findOne(id);
    this.isapi.forget(id);
    await this.devices.remove(device);
  }

  /**
   * Qurilmani tekshiradi va sozlaydi: ma'lumot, soat, tugmalar, hodisa manzili.
   * Natija `online`/`lastError` ga yoziladi; xato tashlanmaydi.
   */
  async connect(device: Device): Promise<StepResult[]> {
    const steps = await this.apply(device);
    const failed = steps.find((step) => !step.ok);
    if (steps[0]?.ok) {
      // Kutilayotgan xodimlar fon rejimida yuboriladi
      void this.sync.processDevice(device).catch((error) => this.logger.warn(describeIsapiError(error)));
    }
    if (failed) this.logger.warn(`${device.name} (${device.ip}): ${failed.name} — ${failed.error}`);
    return steps;
  }

  async apply(device: Device): Promise<StepResult[]> {
    const steps: StepResult[] = [];
    const step = async (name: string, fn: () => Promise<unknown>) => {
      try {
        await fn();
        steps.push({ name, ok: true, error: null });
        return true;
      } catch (error) {
        steps.push({ name, ok: false, error: describeIsapiError(error) });
        return false;
      }
    };

    const online = await step('deviceInfo', async () => {
      const info = await this.isapi.run(device, (client) => client.getDeviceInfo());
      Object.assign(device, {
        model: info.model,
        serialNo: info.serialNo,
        mac: info.mac,
        firmware: info.firmware,
        online: true,
        lastSeenAt: new Date(),
      });
    });

    if (online) {
      await step('time', async () => {
        await this.isapi.run(device, (client) => client.setTime());
        device.lastTimeSetAt = new Date();
      });
      try {
        const attendance = await this.isapi.run(device, (client) => client.configureAttendance(this.flags(device)));
        steps.push(...attendance.map((s) => ({ ...s, name: `attendance:${s.name}` })));
      } catch (error) {
        steps.push({ name: 'attendance', ok: false, error: describeIsapiError(error) });
      }
      await step('httpHost', async () => {
        const ip = await this.isapi.serverAddressFor(device);
        if (!ip) throw new Error('Kompyuterning tarmoq manzili aniqlanmadi');
        const port = Number(process.env.PORT || 3001);
        await this.isapi.run(device, (client) => client.setHttpHost({ ip, port, path: DEVICE_EVENTS_PATH }));
      });
    } else {
      device.online = false;
    }

    const failed = steps.find((s) => !s.ok);
    device.lastError = failed ? `${failed.name}: ${failed.error}` : null;
    // Faqat holat maydonlari — shu orada UI'da o'zgartirilgan nom/sozlamalar bosilib ketmasin
    await this.devices.update(device.id, {
      model: device.model,
      serialNo: device.serialNo,
      mac: device.mac,
      firmware: device.firmware,
      online: device.online,
      lastSeenAt: device.lastSeenAt,
      lastTimeSetAt: device.lastTimeSetAt,
      lastError: device.lastError,
    });
    return steps;
  }

  async applyById(id: number) {
    return { steps: await this.apply(await this.findOne(id)) };
  }

  async syncStaff(id: number) {
    const device = await this.findOne(id);
    const total = await this.sync.queueAllForDevice(device.id);
    const { ok, failed } = await this.sync.processDevice(device);
    return { total, ok, failed };
  }

  flags(device: Device) {
    return { check: device.checkEnabled, break: device.breakEnabled, overtime: device.overtimeEnabled };
  }

  toDto(device: Device, pendingStaff: number) {
    const { password: _password, lastTimeSetAt: _lastTimeSetAt, ...rest } = device;
    return { ...rest, pendingStaff };
  }

  private async ensureIpFree(ip: string, exceptId?: number) {
    const taken = await this.devices.existsBy(exceptId ? { ip, id: Not(exceptId) } : { ip });
    if (taken) throw appError(HttpStatus.CONFLICT, 'DEVICE_IP_TAKEN', "Bu IP manzil bilan qurilma allaqachon qo'shilgan");
  }
}
