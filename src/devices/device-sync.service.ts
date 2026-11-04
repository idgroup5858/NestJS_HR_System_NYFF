import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { StaffPhoto } from '../staff/staff-photo.entity';
import { Staff } from '../staff/staff.entity';
import { DeviceStaff } from './device-staff.entity';
import { Device } from './device.entity';
import { describeIsapiError, IsapiService } from './isapi.service';

export interface DeviceSyncResult {
  deviceId: number;
  deviceName: string;
  ok: boolean;
  error: string | null;
}

/** Terminaldagi ism: lotin harflarida, 32 belgigacha (kesishni klient qiladi). */
export function deviceName(staff: Pick<Staff, 'firstName' | 'lastName'>): string {
  return `${staff.firstName} ${staff.lastName}`.trim();
}

/**
 * Xodimlarni terminallarga yozish/o'chirish navbati (`device_staff`). Har o'zgarish avval
 * navbatga yoziladi, keyin onlayn qurilmalarga darhol yuboriladi; o'chiq qurilmalar
 * keyinroq (onlayn bo'lganda yoki har 5 daqiqada) qayta urinadi.
 */
@Injectable()
export class DeviceSyncService {
  private readonly logger = new Logger(DeviceSyncService.name);

  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    @InjectRepository(DeviceStaff) private readonly rows: Repository<DeviceStaff>,
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    @InjectRepository(StaffPhoto) private readonly photos: Repository<StaffPhoto>,
    private readonly isapi: IsapiService,
  ) {}

  /**
   * Xodim holatini hamma qurilmaga navbatga qo'yadi. Tabel raqami o'zgargan bo'lsa,
   * eski raqam terminaldan o'chiriladi.
   */
  async queueStaff(staff: Staff, previousEmployeeNo?: number): Promise<void> {
    const devices = await this.devices.find({ select: { id: true } });
    const action = staff.status === 'active' ? 'upsert' : 'delete';
    for (const device of devices) {
      await this.upsertRow(device.id, staff.employeeNo, staff.id, action);
      if (previousEmployeeNo !== undefined && previousEmployeeNo !== staff.employeeNo) {
        await this.upsertRow(device.id, previousEmployeeNo, null, 'delete');
      }
    }
  }

  async queueDelete(employeeNo: number): Promise<void> {
    const devices = await this.devices.find({ select: { id: true } });
    for (const device of devices) await this.upsertRow(device.id, employeeNo, null, 'delete');
  }

  /** Yangi qurilma uchun barcha faol xodimlar. */
  async queueAllForDevice(deviceId: number): Promise<number> {
    const active = await this.staff.find({ where: { status: 'active' }, select: { id: true, employeeNo: true } });
    for (const staff of active) await this.upsertRow(deviceId, staff.employeeNo, staff.id, 'upsert');
    return active.length;
  }

  /** Bitta xodimni hamma qurilmaga hozir yuboradi (UI natijani kutadi). */
  async syncStaffNow(staffId: number): Promise<DeviceSyncResult[]> {
    const rows = await this.rows.find({ where: { staffId }, relations: { device: true } });
    const results = await Promise.all(
      rows.map(async (row): Promise<DeviceSyncResult> => {
        const error = await this.processRow(row.device, row);
        return { deviceId: row.deviceId, deviceName: row.device.name, ok: error === null, error };
      }),
    );
    return results.sort((a, b) => a.deviceId - b.deviceId);
  }

  /** Qurilmadagi barcha kutilayotgan yozuvlarni yuboradi. */
  async processDevice(device: Device): Promise<{ ok: number; failed: number }> {
    const rows = await this.rows.find({
      where: { deviceId: device.id, status: In(['pending', 'error']) },
      order: { id: 'ASC' },
    });
    let ok = 0;
    let failed = 0;
    for (const row of rows) {
      const error = await this.processRow(device, row);
      if (error === null) ok++;
      else failed++;
      // Qurilma o'chib qolgan bo'lsa qolganini keyingi safarga qoldiramiz
      if (error && /ulanib bo'lmadi|javob bermadi/.test(error)) break;
    }
    if (rows.length) this.logger.log(`${device.name}: ${ok} ta yuborildi, ${failed} ta xato`);
    return { ok, failed };
  }

  /** Barcha onlayn qurilmalar navbatini yuboradi. */
  async processAll(): Promise<void> {
    const devices = await this.devices.findBy({ online: true });
    for (const device of devices) await this.processDevice(device);
  }

  async pendingCounts(): Promise<Map<number, number>> {
    const counts: { deviceId: number; count: string }[] = await this.rows
      .createQueryBuilder('r')
      .select('r.deviceId', 'deviceId')
      .addSelect('COUNT(*)', 'count')
      .where("r.status IN ('pending', 'error')")
      .groupBy('r.deviceId')
      .getRawMany();
    return new Map(counts.map((row) => [Number(row.deviceId), Number(row.count)]));
  }

  async statusFor(staffId: number) {
    const rows = await this.rows.find({ where: { staffId }, relations: { device: true }, order: { deviceId: 'ASC' } });
    return rows.map((row) => ({
      deviceId: row.deviceId,
      deviceName: row.device.name,
      status: row.status,
      error: row.error,
      updatedAt: row.updatedAt,
    }));
  }

  /** Xatoni qaytaradi; muvaffaqiyatda null. */
  private async processRow(device: Device, row: DeviceStaff): Promise<string | null> {
    if (!device.online) {
      await this.rows.update(row.id, { status: 'pending', error: 'Qurilma onlayn emas' });
      return 'Qurilma onlayn emas';
    }
    try {
      const staff = row.staffId ? await this.staff.findOneBy({ id: row.staffId }) : null;
      const remove = row.action === 'delete' || !staff || staff.status !== 'active' || staff.employeeNo !== row.employeeNo;

      if (remove) {
        await this.isapi.run(device, (client) => client.deleteUser(String(row.employeeNo)));
        await this.rows.delete(row.id);
        return null;
      }

      const photo = staff.hasPhoto ? ((await this.photos.findOneBy({ staffId: staff.id }))?.data ?? null) : null;
      await this.isapi.run(device, async (client) => {
        await client.upsertUser({ employeeNo: String(staff.employeeNo), name: deviceName(staff) });
        if (photo) await client.uploadFace(String(staff.employeeNo), photo);
      });
      await this.rows.update(row.id, { status: 'ok', error: photo ? null : "Rasm yo'q — terminal yuzni tanimaydi", attempts: 0 });
      return null;
    } catch (error) {
      const message = describeIsapiError(error);
      await this.rows.update(row.id, { status: 'error', error: message, attempts: row.attempts + 1 });
      return message;
    }
  }

  private async upsertRow(deviceId: number, employeeNo: number, staffId: number | null, action: 'upsert' | 'delete') {
    await this.rows.upsert(
      { deviceId, employeeNo, staffId, action, status: 'pending', error: null, attempts: 0 },
      { conflictPaths: ['deviceId', 'employeeNo'] },
    );
  }
}
