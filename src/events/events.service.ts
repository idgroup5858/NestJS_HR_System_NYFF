import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Brackets, Repository } from 'typeorm';
import { resolveStatuses } from '../attendance/calculator';
import { CentralService } from '../central/central.service';
import { isAttendanceStatus, type EventSource } from '../common/enums';
import { pageWindow, type Page } from '../common/pagination';
import { compressSnapshot } from '../common/photo';
import { localDate, localTime, parseDeviceTime } from '../common/time';
import type { Device } from '../devices/device.entity';
import { IsapiService } from '../devices/isapi.service';
import { NyffService } from '../nyff/nyff.service';
import { Staff } from '../staff/staff.entity';
import { TelegramNotifier } from '../telegram/telegram.notifier';
import { AccessEvent } from './access-event.entity';
import { isIgnoredEvent } from './event-rules';
import type { EventQueryDto } from './events.dto';
import type { IncomingEvent } from './push-parser';

const HOUR = 3600_000;

export function toEventDto(event: AccessEvent) {
  return {
    id: event.id,
    occurredAt: event.occurredAt,
    date: event.date,
    time: event.time,
    employeeNo: event.employeeNo,
    staffId: event.staffId,
    staffName: event.staff?.fullName ?? event.name,
    // Ro'yxatda xodimning asosiy rasmi ko'rsatiladi (hodisa rasmi saqlanmaydi — faqat Telegramga yuboriladi)
    staffHasPhoto: event.staff?.hasPhoto ?? false,
    staffPhotoVersion: event.staff?.photoVersion ?? 0,
    status: event.status,
    rawStatus: event.rawStatus,
    ignored: event.ignored,
    label: event.label,
    deviceId: event.deviceId,
    deviceName: event.device?.name ?? event.deviceName,
    source: event.source,
  };
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @InjectRepository(AccessEvent) private readonly events: Repository<AccessEvent>,
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    private readonly isapi: IsapiService,
    private readonly notifier: TelegramNotifier,
    private readonly nyff: NyffService,
    private readonly central: CentralService,
  ) {}

  /**
   * Xom hodisani saqlaydi. Dublikat (push + sinxron bir hodisani ikki marta olib kelsa) — null.
   * Rasm olish va Telegram xabari `afterIngest` da. Yangi Kirish / Chiqish hodisasi NYFF markaziga ham navbatga
   * qo'yiladi (NYFF sozlangan bo'lsa; `NyffService.enqueue` xato tashlamaydi), har qanday hisobga olinadigan o'tish
   * esa HR davomatga (`CentralService`).
   * Tugma rejimidagi terminalda tugma bosilmagan hodisa `ignored` bo'lib saqlanadi: davomat, oylik, HR davomat va
   * Telegramga ta'sir qilmaydi, boshqa tugmasiz hodisalarning navbatli yo'nalishiga ham aralashmaydi.
   */
  async ingest(device: Device, incoming: IncomingEvent, source: EventSource): Promise<AccessEvent | null> {
    const occurredAt = parseDeviceTime(incoming.time) ?? new Date();
    const exists = await this.events.existsBy({ deviceId: device.id, employeeNo: incoming.employeeNo, occurredAt });
    if (exists) return null;

    const employeeNo = Number(incoming.employeeNo);
    const staff = Number.isInteger(employeeNo) && employeeNo > 0 ? await this.staff.findOneBy({ employeeNo }) : null;
    const rawStatus = isAttendanceStatus(incoming.attendanceStatus) ? incoming.attendanceStatus : null;
    const ignored = isIgnoredEvent(device, rawStatus);

    const result = await this.events
      .createQueryBuilder()
      .insert()
      .values({
        deviceId: device.id,
        deviceName: device.name,
        serialNo: incoming.serialNo,
        occurredAt,
        date: localDate(occurredAt),
        time: localTime(occurredAt),
        employeeNo: incoming.employeeNo,
        staffId: staff?.id ?? null,
        rawStatus,
        status: rawStatus ?? 'checkIn',
        ignored,
        label: incoming.label?.slice(0, 64) ?? null,
        name: incoming.name?.slice(0, 100) ?? null,
        source,
        pictureUrl: incoming.pictureURL?.slice(0, 500) ?? null,
      })
      .orIgnore()
      .returning('id')
      .execute();
    const id = result.identifiers[0]?.id as number | undefined;
    if (!id) return null;

    await this.nyff.enqueue({ employeeNo: incoming.employeeNo, occurredAt, rawStatus, device: device.name });
    if (staff && !rawStatus && !ignored) await this.recomputeStatuses(staff.id, occurredAt);
    if (staff && !ignored) this.central.poke();
    return this.events.findOneOrFail({ where: { id }, relations: { staff: true } });
  }

  /**
   * Telegram xabari va unga ilova qilinadigan hodisa rasmi (push bilan kelgan yoki terminaldan olinadigan).
   * Rasm diskka ham, hodisaga ham yozilmaydi — faqat xabar bilan navbatga qo'yiladi.
   */
  async afterIngest(device: Device, event: AccessEvent, picture: Buffer | null) {
    // Hodisa rasmi faqat Telegram uchun kerak: xabar yuborilmaydigan bo'lsa terminaldan olinmaydi ham.
    // Tugma rejimida tugma bosilmagan hodisa — kelib-ketish emas, xabar yuborilmaydi.
    if (event.ignored || !event.staff || event.staff.status !== 'active') return;
    const loadPhoto = async (): Promise<Buffer | null> => {
      let photo = picture;
      if (!photo && event.pictureUrl) {
        photo = await this.isapi.run(device, (client) => client.fetchPicture(event.pictureUrl as string)).catch(() => null);
      }
      return photo ? compressSnapshot(photo).catch(() => null) : null;
    };
    try {
      await this.notifier.event(
        {
          eventId: event.id,
          occurredAt: event.occurredAt,
          staff: event.staff,
          status: event.status,
          date: event.date,
          time: event.time,
          deviceName: device.name,
          source: event.source,
        },
        loadPhoto,
      );
    } catch (error) {
      this.logger.warn(`Hodisa ${event.id}: ${(error as Error).message}`);
    }
  }

  /**
   * Tugmasiz (holatsiz) hodisalar uchun navbatli kirish/chiqishni qayta hisoblaydi.
   * Kechikib kelgan hodisa keyingilarining yo'nalishini o'zgartirishi mumkin.
   */
  private async recomputeStatuses(staffId: number, around: Date) {
    const windowStart = new Date(around.getTime() - 40 * HOUR);
    const rows = await this.events.find({
      where: { staffId, ignored: false, occurredAt: Between(windowStart, new Date(around.getTime() + 24 * HOUR)) },
      order: { occurredAt: 'ASC', id: 'ASC' },
      select: { id: true, occurredAt: true, rawStatus: true, status: true },
    });
    const resolved = resolveStatuses(rows);
    // Oyna boshidagi hodisalarning oldingisi oynadan tashqarida bo'lishi mumkin — ularga tegilmaydi
    const safeFrom = around.getTime() - 16 * HOUR;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.rawStatus && row.status !== resolved[i] && row.occurredAt.getTime() >= safeFrom) {
        await this.events.update(row.id, { status: resolved[i], nyffSent: false });
      }
    }
  }

  async list(query: EventQueryDto): Promise<Page<ReturnType<typeof toEventDto>>> {
    const { page, limit, skip, take } = pageWindow(query, 50);
    const qb = this.events
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.staff', 'staff')
      .leftJoinAndSelect('e.device', 'device')
      .orderBy('e.occurredAt', 'DESC')
      .addOrderBy('e.id', 'DESC')
      .skip(skip)
      .take(take);
    if (query.dateFrom) qb.andWhere('e.date >= :dateFrom', { dateFrom: query.dateFrom });
    if (query.dateTo) qb.andWhere('e.date <= :dateTo', { dateTo: query.dateTo });
    if (query.staffId) qb.andWhere('e.staffId = :staffId', { staffId: query.staffId });
    if (query.deviceId) qb.andWhere('e.deviceId = :deviceId', { deviceId: query.deviceId });
    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        new Brackets((w) => {
          w.where("CONCAT_WS(' ', staff.lastName, staff.firstName, staff.middleName) ILIKE :search", { search: `%${search}%` })
            .orWhere("CONCAT_WS(' ', staff.firstName, staff.lastName) ILIKE :search", { search: `%${search}%` })
            .orWhere('e.name ILIKE :search', { search: `%${search}%` })
            .orWhere('e.employeeNo = :exact', { exact: search });
        }),
      );
    }
    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map(toEventDto), total, page, limit };
  }

  /** Davomat hisobi uchun: xodimlar hodisalari [from, to] sanalar oralig'ida (hisobga olinmaydiganlarisiz). */
  findForStaff(staffIds: number[], from: string, to: string) {
    if (staffIds.length === 0) return Promise.resolve([] as AccessEvent[]);
    return this.events
      .createQueryBuilder('e')
      .where('e.staffId IN (:...staffIds)', { staffIds })
      .andWhere('e.date BETWEEN :from AND :to', { from, to })
      .andWhere('e.ignored = false')
      .orderBy('e.occurredAt', 'ASC')
      .getMany();
  }
}
