import { BadRequestException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { Brackets, Not, Repository } from 'typeorm';
import { appError, notFound } from '../common/errors';
import { pageWindow, type Page } from '../common/pagination';
import { normalizeFacePhoto } from '../common/photo';
import { DeviceSyncService } from '../devices/device-sync.service';
import { Plan } from '../plans/plan.entity';
import { SETTING, SettingsService } from '../settings/settings.service';
import { TelegramSubscriber } from '../telegram/telegram.entities';
import { StaffPhoto } from './staff-photo.entity';
import { CreateStaffDto, StaffQueryDto, UpdateStaffDto } from './staff.dto';
import { Staff } from './staff.entity';

export function newTelegramToken(): string {
  return randomBytes(12).toString('base64url');
}

export function toStaffDto(staff: Staff, subscribed = false) {
  return {
    id: staff.id,
    employeeNo: staff.employeeNo,
    firstName: staff.firstName,
    lastName: staff.lastName,
    middleName: staff.middleName,
    fullName: staff.fullName,
    birthDate: staff.birthDate,
    gender: staff.gender,
    phone: staff.phone,
    address: staff.address,
    salary: staff.salary,
    overtimeRate: staff.overtimeRate,
    overtimeType: staff.overtimeType,
    planId: staff.planId,
    plan: staff.plan
      ? { id: staff.plan.id, name: staff.plan.name, shift: staff.plan.shift, payType: staff.plan.payType }
      : null,
    penaltyEnabled: staff.penaltyEnabled,
    telegramNotify: staff.telegramNotify,
    telegramSubscribed: subscribed,
    hasPhoto: staff.hasPhoto,
    photoVersion: staff.photoVersion,
    status: staff.status,
    dismissedAt: staff.dismissedAt,
    createdAt: staff.createdAt,
    updatedAt: staff.updatedAt,
  };
}

export type StaffDto = ReturnType<typeof toStaffDto>;

@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    @InjectRepository(StaffPhoto) private readonly photos: Repository<StaffPhoto>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(TelegramSubscriber) private readonly subscribers: Repository<TelegramSubscriber>,
    private readonly sync: DeviceSyncService,
    private readonly settings: SettingsService,
  ) {}

  async findAll(query: StaffQueryDto): Promise<Page<StaffDto>> {
    const { page, limit, skip, take } = pageWindow(query);
    const qb = this.staff
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.plan', 'plan')
      .where('s.status = :status', { status: query.status ?? 'active' })
      .orderBy('s.employeeNo', 'ASC')
      .skip(skip)
      .take(take);
    if (query.planId) qb.andWhere('s.planId = :planId', { planId: query.planId });
    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        new Brackets((w) => {
          w.where("CONCAT_WS(' ', s.lastName, s.firstName, s.middleName) ILIKE :search", { search: `%${search}%` })
            .orWhere("CONCAT_WS(' ', s.firstName, s.lastName) ILIKE :search", { search: `%${search}%` })
            .orWhere('CAST(s.employeeNo AS TEXT) LIKE :exact', { exact: `${search}%` })
            .orWhere('s.phone LIKE :phone', { phone: `%${search}%` });
        }),
      );
    }
    const [rows, total] = await qb.getManyAndCount();
    const subscribed = await this.subscribedSet(rows.map((row) => row.id));
    return { items: rows.map((row) => toStaffDto(row, subscribed.has(row.id))), total, page, limit };
  }

  async findEntity(id: number): Promise<Staff> {
    const staff = await this.staff.findOne({ where: { id }, relations: { plan: true } });
    if (!staff) throw notFound('Xodim topilmadi');
    return staff;
  }

  async detail(id: number) {
    const staff = await this.findEntity(id);
    const subscribed = await this.subscribedSet([id]);
    return { ...toStaffDto(staff, subscribed.has(id)), deviceSync: await this.sync.statusFor(id) };
  }

  async nextEmployeeNo() {
    const row: { max: number | null } | undefined = await this.staff
      .createQueryBuilder('s')
      .select('MAX(s.employeeNo)', 'max')
      .getRawOne();
    return { employeeNo: Number(row?.max ?? 0) + 1 };
  }

  async create(dto: CreateStaffDto) {
    await this.ensureEmployeeNoFree(dto.employeeNo);
    await this.ensurePlan(dto.planId);
    const staff = this.staff.create({
      ...dto,
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      middleName: dto.middleName?.trim() || null,
      planId: dto.planId ?? null,
      penaltyEnabled: Boolean(dto.planId) && (dto.penaltyEnabled ?? false),
      telegramToken: newTelegramToken(),
      status: 'active',
    });
    const saved = await this.staff.save(staff);
    await this.syncToDevices(saved);
    return this.detail(saved.id);
  }

  async update(id: number, dto: UpdateStaffDto) {
    const staff = await this.findEntity(id);
    const previousEmployeeNo = staff.employeeNo;
    if (dto.employeeNo !== undefined && dto.employeeNo !== staff.employeeNo) await this.ensureEmployeeNoFree(dto.employeeNo, id);
    if (dto.planId !== undefined) await this.ensurePlan(dto.planId);

    const patch: Partial<Staff> = { ...dto };
    if (dto.firstName !== undefined) patch.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) patch.lastName = dto.lastName.trim();
    if (dto.middleName !== undefined) patch.middleName = dto.middleName?.trim() || null;
    if (dto.planId !== undefined) patch.planId = dto.planId ?? null;
    // Rejasiz xodimda jarima bo'lmaydi
    const planId = patch.planId !== undefined ? patch.planId : staff.planId;
    if (!planId) patch.penaltyEnabled = false;

    const deviceFieldsChanged =
      (patch.employeeNo !== undefined && patch.employeeNo !== staff.employeeNo) ||
      (patch.firstName !== undefined && patch.firstName !== staff.firstName) ||
      (patch.lastName !== undefined && patch.lastName !== staff.lastName);

    // `update` — yuklangan `plan` relation yangi planId ni bosib ketmasligi uchun
    await this.staff.update(id, patch);
    if (deviceFieldsChanged && staff.status === 'active') {
      await this.syncToDevices(await this.findEntity(id), previousEmployeeNo);
    }
    return this.detail(id);
  }

  async remove(id: number) {
    const staff = await this.findEntity(id);
    await this.sync.queueDelete(staff.employeeNo);
    // Rasm ham birga o'chadi (staff_photos → ON DELETE CASCADE)
    await this.staff.remove(staff);
    // Terminaldan o'chirish fon rejimida (qurilma o'chiq bo'lsa keyinroq)
    void this.processAllDevices();
  }

  async setPhoto(id: number, file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException(['Rasm fayli yuborilmadi']);
    const staff = await this.findEntity(id);
    let photo: Buffer;
    try {
      photo = await normalizeFacePhoto(file.buffer);
    } catch {
      throw new BadRequestException(["Rasmni o'qib bo'lmadi — JPEG yoki PNG yuboring"]);
    }
    await this.savePhoto(staff, photo);
    if (staff.status === 'active') await this.syncToDevices(staff);
    return this.detail(id);
  }

  async photo(id: number): Promise<Buffer> {
    const row = await this.photos.findOneBy({ staffId: id });
    if (!row) throw notFound("Rasm yo'q");
    return row.data;
  }

  /** Rasmni bazaga yozadi va `photoVersion` ni oshiradi (import ham shuni ishlatadi). */
  async savePhoto(staff: Staff, photo: Buffer) {
    await this.photos.upsert({ staffId: staff.id, data: photo }, ['staffId']);
    staff.hasPhoto = true;
    staff.photoVersion = (staff.photoVersion ?? 0) + 1;
    await this.staff.update(staff.id, { hasPhoto: true, photoVersion: staff.photoVersion });
  }

  async dismiss(id: number, date: string) {
    const staff = await this.findEntity(id);
    staff.status = 'dismissed';
    staff.dismissedAt = date;
    await this.staff.save(staff);
    await this.syncToDevices(staff);
    return this.detail(id);
  }

  async restore(id: number) {
    const staff = await this.findEntity(id);
    staff.status = 'active';
    staff.dismissedAt = null;
    await this.staff.save(staff);
    await this.syncToDevices(staff);
    return this.detail(id);
  }

  async syncNow(id: number) {
    const staff = await this.findEntity(id);
    if (staff.status !== 'active') throw appError(HttpStatus.CONFLICT, 'STAFF_DISMISSED', 'Xodim ishdan bo‘shatilgan');
    await this.sync.queueStaff(staff);
    return { results: await this.sync.syncStaffNow(id) };
  }

  async telegramLink(id: number) {
    const staff = await this.findEntity(id);
    return { url: await this.linkFor(staff) };
  }

  async regenerateTelegramLink(id: number) {
    const staff = await this.findEntity(id);
    staff.telegramToken = newTelegramToken();
    await this.staff.save(staff);
    // Eski havola orqali obuna bo'lganlar ham bekor qilinadi
    await this.subscribers.delete({ staffId: id, kind: 'staff' });
    return { url: await this.linkFor(staff) };
  }

  private async linkFor(staff: Staff): Promise<string | null> {
    const username = await this.settings.get(SETTING.telegramUsername);
    return username ? `https://t.me/${username}?start=S-${staff.telegramToken}` : null;
  }

  /**
   * Navbatga qo'yadi va onlayn qurilmalarga darhol yuboradi (bo'shatilgan xodim — terminallardan o'chiriladi).
   * Eski tabel raqamini o'chirish yozuvi xodimga bog'lanmagan, u fon rejimida yuboriladi.
   */
  private async syncToDevices(staff: Staff, previousEmployeeNo?: number) {
    await this.sync.queueStaff(staff, previousEmployeeNo);
    await this.sync.syncStaffNow(staff.id);
    if (previousEmployeeNo !== undefined && previousEmployeeNo !== staff.employeeNo) void this.processAllDevices();
  }

  private async processAllDevices() {
    try {
      await this.sync.processAll();
    } catch (error) {
      this.logger.warn((error as Error).message);
    }
  }

  private async subscribedSet(ids: number[]): Promise<Set<number>> {
    if (ids.length === 0) return new Set();
    const rows = await this.subscribers
      .createQueryBuilder('t')
      .select('DISTINCT t.staffId', 'staffId')
      .where("t.kind = 'staff'")
      .andWhere('t.staffId IN (:...ids)', { ids })
      .getRawMany<{ staffId: number }>();
    return new Set(rows.map((row) => Number(row.staffId)));
  }

  private async ensureEmployeeNoFree(employeeNo: number, exceptId?: number) {
    const taken = await this.staff.existsBy(exceptId ? { employeeNo, id: Not(exceptId) } : { employeeNo });
    if (taken) throw appError(HttpStatus.CONFLICT, 'EMPLOYEE_NO_TAKEN', `${employeeNo} tabel raqami band`);
  }

  private async ensurePlan(planId: number | null | undefined) {
    if (planId && !(await this.plans.existsBy({ id: planId }))) throw notFound('Ish rejasi topilmadi');
  }
}
