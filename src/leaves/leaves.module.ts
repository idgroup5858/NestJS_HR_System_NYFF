import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Brackets, Repository } from 'typeorm';
import { CentralModule, LocalPayGuard } from '../central/central.module';
import { LEAVE_TYPES, type LeaveType } from '../common/enums';
import { notFound } from '../common/errors';
import { PageQueryDto, pageWindow } from '../common/pagination';
import { DATE_PATTERN, HHMM_PATTERN } from '../common/time';
import { Staff } from '../staff/staff.entity';
import { TelegramModule } from '../telegram/telegram.module';
import { TelegramNotifier } from '../telegram/telegram.notifier';
import { Leave } from './leave.entity';

class LeaveInputDto {
  @IsIn(LEAVE_TYPES)
  type: LeaveType;

  @IsOptional()
  @Matches(DATE_PATTERN)
  dateFrom?: string;

  @IsOptional()
  @Matches(DATE_PATTERN)
  dateTo?: string;

  @IsOptional()
  @Matches(DATE_PATTERN)
  date?: string;

  @IsOptional()
  @Matches(HHMM_PATTERN)
  timeFrom?: string;

  @IsOptional()
  @Matches(HHMM_PATTERN)
  timeTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string | null;
}

/** Tahrirlashda tur ham ixtiyoriy — berilmasa mavjud ruxsatniki olinadi. */
class UpdateLeaveDto extends PartialType(LeaveInputDto) {}

class CreateLeaveDto extends LeaveInputDto {
  @IsOptional()
  @IsInt()
  staffId?: number;

  @IsOptional()
  @IsBoolean()
  allStaff?: boolean;
}

class LeaveQueryDto extends PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  staffId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

function toLeaveDto(leave: Leave) {
  return {
    id: leave.id,
    staffId: leave.staffId,
    staffName: leave.staff?.fullName ?? '',
    employeeNo: leave.staff?.employeeNo ?? null,
    type: leave.type,
    dateFrom: leave.dateFrom,
    dateTo: leave.dateTo,
    date: leave.date,
    timeFrom: leave.timeFrom,
    timeTo: leave.timeTo,
    comment: leave.comment,
    createdAt: leave.createdAt,
  };
}

/** Tur bo'yicha kerakli maydonlarni tekshiradi va keraksizlarini tozalaydi. */
function normalizeLeave(input: LeaveInputDto): Pick<Leave, 'type' | 'dateFrom' | 'dateTo' | 'date' | 'timeFrom' | 'timeTo' | 'comment'> {
  if (input.type === 'days') {
    if (!input.dateFrom || !input.dateTo) throw new BadRequestException(['Boshlanish va tugash sanasi kerak']);
    if (input.dateFrom > input.dateTo) throw new BadRequestException(["Boshlanish sanasi tugash sanasidan keyin bo'lmasligi kerak"]);
    return { type: 'days', dateFrom: input.dateFrom, dateTo: input.dateTo, date: null, timeFrom: null, timeTo: null, comment: input.comment?.trim() || null };
  }
  if (!input.date || !input.timeFrom || !input.timeTo) throw new BadRequestException(['Sana va soat oralig‘i kerak']);
  return { type: 'hours', dateFrom: null, dateTo: null, date: input.date, timeFrom: input.timeFrom, timeTo: input.timeTo, comment: input.comment?.trim() || null };
}

@Injectable()
export class LeavesService {
  constructor(
    @InjectRepository(Leave) private readonly leaves: Repository<Leave>,
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    private readonly notifier: TelegramNotifier,
  ) {}

  async list(query: LeaveQueryDto) {
    const { page, limit, skip, take } = pageWindow(query);
    const qb = this.leaves
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.staff', 'staff')
      .orderBy('l.id', 'DESC')
      .skip(skip)
      .take(take);
    if (query.staffId) qb.andWhere('l.staffId = :staffId', { staffId: query.staffId });
    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        new Brackets((w) => {
          w.where("CONCAT_WS(' ', staff.lastName, staff.firstName, staff.middleName) ILIKE :search", { search: `%${search}%` }).orWhere(
            'CAST(staff.employeeNo AS TEXT) LIKE :exact',
            { exact: `${search}%` },
          );
        }),
      );
    }
    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map(toLeaveDto), total, page, limit };
  }

  async create(dto: CreateLeaveDto) {
    const values = normalizeLeave(dto);
    let targets: Staff[];
    if (dto.allStaff) targets = await this.staff.findBy({ status: 'active' });
    else {
      if (!dto.staffId) throw new BadRequestException(['Xodim tanlanmagan']);
      const staff = await this.staff.findOneBy({ id: dto.staffId });
      if (!staff) throw notFound('Xodim topilmadi');
      targets = [staff];
    }
    for (const staff of targets) {
      await this.leaves.save(this.leaves.create({ ...values, staffId: staff.id }));
      await this.notifier.leave({ staff, ...values }, false);
    }
    return { created: targets.length };
  }

  async update(id: number, dto: UpdateLeaveDto) {
    const leave = await this.leaves.findOne({ where: { id }, relations: { staff: true } });
    if (!leave) throw notFound('Ruxsat topilmadi');
    const merged = { ...leave } as Record<string, unknown>;
    for (const [key, value] of Object.entries(dto)) if (value !== undefined) merged[key] = value;
    const values = normalizeLeave(merged as unknown as LeaveInputDto);
    Object.assign(leave, values);
    await this.leaves.save(leave);
    await this.notifier.leave({ staff: leave.staff, ...values }, false);
    return toLeaveDto(leave);
  }

  async remove(id: number) {
    const leave = await this.leaves.findOne({ where: { id }, relations: { staff: true } });
    if (!leave) throw notFound('Ruxsat topilmadi');
    await this.leaves.remove(leave);
    await this.notifier.leave({ ...leave, staff: leave.staff }, true);
  }
}

@UseGuards(LocalPayGuard)
@Controller('leaves')
class LeavesController {
  constructor(private readonly leaves: LeavesService) {}

  @Get()
  list(@Query() query: LeaveQueryDto) {
    return this.leaves.list(query);
  }

  @Post()
  create(@Body() dto: CreateLeaveDto) {
    return this.leaves.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateLeaveDto) {
    return this.leaves.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.leaves.remove(id);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Leave, Staff]), TelegramModule, CentralModule],
  controllers: [LeavesController],
  providers: [LeavesService],
})
export class LeavesModule {}
