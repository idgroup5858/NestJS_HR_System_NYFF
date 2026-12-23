import {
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
import { IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { Repository } from 'typeorm';
import { AttendanceModule } from '../attendance/attendance.module';
import { AttendanceService } from '../attendance/attendance.service';
import { CentralModule, LocalPayGuard } from '../central/central.module';
import { PAYMENT_METHODS, PAYMENT_TYPES, type PaymentMethod, type PaymentType } from '../common/enums';
import { notFound } from '../common/errors';
import { PageQueryDto, pageWindow } from '../common/pagination';
import { currentMonth, DATE_PATTERN, localTime, MONTH_PATTERN, today } from '../common/time';
import { Staff } from '../staff/staff.entity';
import { TelegramModule } from '../telegram/telegram.module';
import { TelegramNotifier } from '../telegram/telegram.notifier';
import { Payment } from './payment.entity';

class CreatePaymentDto {
  @IsInt()
  staffId: number;

  @IsIn(PAYMENT_TYPES)
  type: PaymentType;

  @IsInt()
  @Min(1)
  amount: number;

  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string | null;

  @IsOptional()
  @Matches(DATE_PATTERN)
  date?: string;

  @IsOptional()
  @Matches(/^\d{2}:\d{2}(:\d{2})?$/)
  time?: string;
}

class UpdatePaymentDto extends PartialType(CreatePaymentDto) {}

class PaymentQueryDto extends PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  staffId?: number;

  @IsOptional()
  @Matches(MONTH_PATTERN)
  month?: string;

  @IsOptional()
  @IsIn(PAYMENT_TYPES)
  type?: PaymentType;
}

class MonthQueryDto {
  @IsOptional()
  @Matches(MONTH_PATTERN)
  month?: string;
}

function toPaymentDto(payment: Payment) {
  return {
    id: payment.id,
    staffId: payment.staffId,
    staffName: payment.staff?.fullName ?? '',
    employeeNo: payment.staff?.employeeNo ?? null,
    type: payment.type,
    amount: payment.amount,
    method: payment.method,
    comment: payment.comment,
    date: payment.date,
    time: payment.time,
    salarySnapshot: payment.salarySnapshot,
    createdAt: payment.createdAt,
  };
}

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    private readonly attendance: AttendanceService,
    private readonly notifier: TelegramNotifier,
  ) {}

  async list(query: PaymentQueryDto) {
    const { page, limit, skip, take } = pageWindow(query);
    const qb = this.payments
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.staff', 'staff')
      .orderBy('p.date', 'DESC')
      .addOrderBy('p.id', 'DESC')
      .skip(skip)
      .take(take);
    if (query.staffId) qb.andWhere('p.staffId = :staffId', { staffId: query.staffId });
    if (query.month) qb.andWhere("to_char(p.date, 'YYYY-MM') = :month", { month: query.month });
    if (query.type) qb.andWhere('p.type = :type', { type: query.type });
    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map(toPaymentDto), total, page, limit };
  }

  async create(dto: CreatePaymentDto) {
    const staff = await this.staff.findOneBy({ id: dto.staffId });
    if (!staff) throw notFound('Xodim topilmadi');
    const payment = await this.payments.save(
      this.payments.create({
        ...dto,
        comment: dto.comment?.trim() || null,
        date: dto.date ?? today(),
        time: dto.time ?? localTime(new Date()),
        salarySnapshot: staff.salary,
      }),
    );
    await this.notifier.payment({ ...payment, staff }, false);
    return toPaymentDto({ ...payment, staff } as Payment);
  }

  async update(id: number, dto: UpdatePaymentDto) {
    const payment = await this.payments.findOne({ where: { id }, relations: { staff: true } });
    if (!payment) throw notFound('To‘lov topilmadi');
    if (dto.staffId !== undefined && dto.staffId !== payment.staffId) {
      const staff = await this.staff.findOneBy({ id: dto.staffId });
      if (!staff) throw notFound('Xodim topilmadi');
      payment.staff = staff;
    }
    Object.assign(payment, dto);
    if (dto.comment !== undefined) payment.comment = dto.comment?.trim() || null;
    await this.payments.save(payment);
    return toPaymentDto(payment);
  }

  async remove(id: number) {
    const payment = await this.payments.findOne({ where: { id }, relations: { staff: true } });
    if (!payment) throw notFound('To‘lov topilmadi');
    await this.payments.remove(payment);
    await this.notifier.payment(payment, true);
  }

  /** Xodimning oyi: hisoblangan oylik, berilganlar, to'lanishi kerak (PLAN.md §5.4). */
  async staffMonth(staffId: number, month: string) {
    const staff = await this.staff.findOne({ where: { id: staffId }, relations: { plan: true } });
    if (!staff) throw notFound('Xodim topilmadi');
    const [salary, payments, debtTotal] = await Promise.all([
      this.attendance.salaryFor(staff, month),
      this.payments
        .createQueryBuilder('p')
        .where('p.staffId = :staffId', { staffId })
        .andWhere("to_char(p.date, 'YYYY-MM') = :month", { month })
        .orderBy('p.date', 'DESC')
        .addOrderBy('p.id', 'DESC')
        .getMany(),
      this.sumByStaff(['debt']).then((map) => map.get(staffId) ?? 0),
    ]);
    const sumOf = (...types: PaymentType[]) =>
      payments.filter((p) => types.includes(p.type)).reduce((sum, p) => sum + p.amount, 0);
    const paid = sumOf('advance', 'salary');
    return {
      month,
      salary,
      paid,
      bonus: sumOf('bonus'),
      debt: sumOf('debt'),
      debtTotal,
      toPay: salary.total - paid,
      payments: payments.map((p) => toPaymentDto({ ...p, staff } as Payment)),
    };
  }

  /** Umumiy moliya: byudjet (faol xodimlar oyliklari), berilgan, qolgan, qarzdorlar. */
  async overview(month: string) {
    const active = await this.staff.find({ where: { status: 'active' }, order: { employeeNo: 'ASC' } });
    const [paidMap, debtMap] = await Promise.all([this.sumByStaff(['advance', 'salary'], month), this.sumByStaff(['debt'])]);
    const budget = active.reduce((sum, s) => sum + s.salary, 0);
    const paid = active.reduce((sum, s) => sum + (paidMap.get(s.id) ?? 0), 0);
    const debtors = active
      .filter((s) => (debtMap.get(s.id) ?? 0) > 0)
      .map((s) => ({ staffId: s.id, fullName: s.fullName, amount: debtMap.get(s.id) ?? 0 }));
    const unpaid = active
      .map((s) => ({ staffId: s.id, fullName: s.fullName, salary: s.salary, paid: paidMap.get(s.id) ?? 0 }))
      .map((row) => ({ ...row, remaining: row.salary - row.paid }))
      .filter((row) => row.remaining > 0);
    return {
      month,
      budget,
      paid,
      remaining: budget - paid,
      debtTotal: debtors.reduce((sum, d) => sum + d.amount, 0),
      debtors,
      unpaid,
    };
  }

  private async sumByStaff(types: PaymentType[], month?: string): Promise<Map<number, number>> {
    const qb = this.payments
      .createQueryBuilder('p')
      .select('p.staffId', 'staffId')
      .addSelect('SUM(p.amount)', 'total')
      .where('p.type IN (:...types)', { types })
      .groupBy('p.staffId');
    if (month) qb.andWhere("to_char(p.date, 'YYYY-MM') = :month", { month });
    const rows = await qb.getRawMany<{ staffId: number; total: string }>();
    return new Map(rows.map((row) => [Number(row.staffId), Number(row.total)]));
  }
}

@UseGuards(LocalPayGuard)
@Controller('payments')
class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list(@Query() query: PaymentQueryDto) {
    return this.payments.list(query);
  }

  @Post()
  create(@Body() dto: CreatePaymentDto) {
    return this.payments.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePaymentDto) {
    return this.payments.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.payments.remove(id);
  }
}

@Controller('finance')
class FinanceController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('staff/:id')
  staff(@Param('id', ParseIntPipe) id: number, @Query() query: MonthQueryDto) {
    return this.payments.staffMonth(id, query.month ?? currentMonth());
  }

  @Get('overview')
  overview(@Query() query: MonthQueryDto) {
    return this.payments.overview(query.month ?? currentMonth());
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Staff]), AttendanceModule, TelegramModule, CentralModule],
  controllers: [PaymentsController, FinanceController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
