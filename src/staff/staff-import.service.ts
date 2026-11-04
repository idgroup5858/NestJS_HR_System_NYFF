import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { normalizeFacePhoto } from '../common/photo';
import { DeviceSyncService } from '../devices/device-sync.service';
import { DevicesService } from '../devices/devices.service';
import { IsapiService, toHttpError } from '../devices/isapi.service';
import { Staff } from './staff.entity';
import { newTelegramToken, StaffService } from './staff.service';

/** Terminaldagi ism → ism/familiya. Eski tizim boshiga mijoz raqamini qo'shgan ("5 Ali Valiyev") — u tashlanadi. */
export function splitDeviceName(name: string): { firstName: string; lastName: string; middleName: string | null } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length > 1 && /^\d+$/.test(parts[0])) parts.shift();
  return {
    firstName: parts[0] ?? '-',
    lastName: parts[1] ?? '-',
    middleName: parts.length > 2 ? parts.slice(2).join(' ') : null,
  };
}

/** Terminalda oldindan bor xodimlarni tizimga olish (yuz rasmi bilan). */
@Injectable()
export class StaffImportService {
  private readonly logger = new Logger(StaffImportService.name);

  constructor(
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    private readonly staffService: StaffService,
    private readonly devices: DevicesService,
    private readonly isapi: IsapiService,
    private readonly sync: DeviceSyncService,
  ) {}

  async deviceUsers(deviceId: number) {
    const device = await this.devices.findOne(deviceId);
    const users = await this.isapi.run(device, (client) => client.listUsers()).catch((error) => {
      throw toHttpError(error);
    });
    const numbers = users.map((u) => Number(u.employeeNo)).filter((n) => Number.isInteger(n) && n > 0);
    const existing = numbers.length
      ? await this.staff.find({ where: { employeeNo: In(numbers) }, select: { employeeNo: true } })
      : [];
    const known = new Set(existing.map((s) => s.employeeNo));
    return users.map((user) => ({
      employeeNo: user.employeeNo,
      name: user.name,
      hasFace: user.numOfFace > 0,
      existsInSystem: known.has(Number(user.employeeNo)),
    }));
  }

  async importUsers(deviceId: number, employeeNos: string[]) {
    const device = await this.devices.findOne(deviceId);
    const users = await this.isapi.run(device, (client) => client.listUsers()).catch((error) => {
      throw toHttpError(error);
    });
    const byNo = new Map(users.map((user) => [user.employeeNo, user]));
    let imported = 0;
    let skipped = 0;

    for (const employeeNoText of employeeNos) {
      const user = byNo.get(employeeNoText);
      const employeeNo = Number(employeeNoText);
      // Tizimda tabel raqami — musbat butun son
      if (!user || !Number.isInteger(employeeNo) || employeeNo <= 0 || (await this.staff.existsBy({ employeeNo }))) {
        skipped++;
        continue;
      }
      const staff = await this.staff.save(
        this.staff.create({
          employeeNo,
          ...splitDeviceName(user.name),
          salary: 0,
          planId: null,
          penaltyEnabled: false,
          telegramToken: newTelegramToken(),
          status: 'active',
        }),
      );
      try {
        const face = user.numOfFace > 0 ? await this.isapi.run(device, (client) => client.getFace(employeeNoText)) : null;
        if (face) await this.staffService.savePhoto(staff, await normalizeFacePhoto(face));
      } catch (error) {
        this.logger.warn(`${employeeNo} rasmi olinmadi: ${(error as Error).message}`);
      }
      await this.sync.queueStaff(staff);
      imported++;
    }

    // Boshqa terminallarga fon rejimida yuboriladi
    void this.sync.processAll().catch((error) => this.logger.warn((error as Error).message));
    return { imported, skipped };
  }
}
