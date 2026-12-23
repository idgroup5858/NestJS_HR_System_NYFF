import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { CentralService } from '../central/central.service';
import { planView, type StaffTerms } from '../central/central.terms';
import { notFound } from '../common/errors';
import { pageWindow } from '../common/pagination';
import { addDays, dateRange, localDate, monthBounds, today } from '../common/time';
import { EventsService } from '../events/events.service';
import { Leave } from '../leaves/leave.entity';
import { Penalty } from '../penalties/penalty.entity';
import { Staff } from '../staff/staff.entity';
import { toStaffDto } from '../staff/staff.service';
import { calculate, CalcEvent, CalcLeave, CalcPenalty, CalcPlan, CalcResult } from './calculator';

const MAX_RANGE_DAYS = 400;

interface Context {
  events: Map<number, CalcEvent[]>;
  leaves: Map<number, CalcLeave[]>;
  penalties: CalcPenalty[];
}

function group<T>(items: T[], key: (item: T) => number): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
    @InjectRepository(Leave) private readonly leaves: Repository<Leave>,
    @InjectRepository(Penalty) private readonly penalties: Repository<Penalty>,
    private readonly events: EventsService,
    private readonly central: CentralService,
  ) {}

  /** Bir xodim: kunlar, jami vaqtlar, oylik (oylik NYFF admin panelida hisoblansa — `null`). */
  async staffAttendance(id: number, from: string, to: string, includeLeave: boolean) {
    this.checkRange(from, to);
    const staff = await this.staff.findOne({ where: { id }, relations: { plan: true } });
    if (!staff) throw notFound('Xodim topilmadi');
    const context = await this.context([staff], from, to);
    const result = this.compute(staff, context, from, to, includeLeave);
    const terms = this.central.termsOf(staff.uid);
    if (terms) return { staff: toStaffDto(staff, false, terms), plan: terms.plan && planView(terms.plan), ...result, salary: null };
    return { staff: toStaffDto(staff, false, null), plan: staff.plan, ...result };
  }

  /** Moliya uchun oylik hisobi (ruxsat kunlarisiz). */
  async salaryFor(staff: Staff, month: string): Promise<CalcResult['salary']> {
    const { from, to } = monthBounds(month);
    const withPlan = staff.plan !== undefined ? staff : await this.staff.findOneOrFail({ where: { id: staff.id }, relations: { plan: true } });
    const context = await this.context([withPlan], from, to);
    return this.compute(withPlan, context, from, to, false).salary;
  }

  async today(date = today()) {
    const staffList = await this.activeStaff();
    const context = await this.context(staffList, date, date);
    const items = staffList.map((staff) => {
      const day = this.compute(staff, context, date, date, false).days[0];
      return {
        staffId: staff.id,
        employeeNo: staff.employeeNo,
        fullName: staff.fullName,
        planName: this.planOf(staff)?.name ?? null,
        status: day.status,
        firstIn: day.firstIn,
        lastOut: day.lastOut,
        lateSeconds: day.segments.reduce((sum, segment) => sum + segment.lateSeconds, 0),
      };
    });
    return {
      date,
      totalStaff: staffList.length,
      present: items.filter((i) => i.status === 'present' || i.status === 'late').length,
      absent: items.filter((i) => i.status === 'absent').length,
      late: items.filter((i) => i.status === 'late').length,
      onLeave: items.filter((i) => i.status === 'leave').length,
      items,
    };
  }

  async summary(from: string, to: string) {
    this.checkRange(from, to, 62);
    const staffList = await this.activeStaff();
    const context = await this.context(staffList, from, to);
    const dates = dateRange(from, to);
    const rows = dates.map((date) => ({ date, present: 0, absent: 0, late: 0 }));
    for (const staff of staffList) {
      const { days } = this.compute(staff, context, from, to, false);
      days.forEach((day, index) => {
        if (day.status === 'present' || day.status === 'late') rows[index].present++;
        if (day.status === 'late') rows[index].late++;
        if (day.status === 'absent') rows[index].absent++;
      });
    }
    return rows;
  }

  async monthly(month: string, search: string | undefined, page?: number, limit?: number) {
    const { from, to } = monthBounds(month);
    const window = pageWindow({ page, limit }, 25);
    const qb = this.staff
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.plan', 'plan')
      .where("s.status = 'active'")
      .orderBy('s.employeeNo', 'ASC')
      .skip(window.skip)
      .take(window.take);
    const text = search?.trim();
    if (text) {
      qb.andWhere(
        new Brackets((w) => {
          w.where("CONCAT_WS(' ', s.lastName, s.firstName, s.middleName) ILIKE :search", { search: `%${text}%` }).orWhere(
            'CAST(s.employeeNo AS TEXT) LIKE :exact',
            { exact: `${text}%` },
          );
        }),
      );
    }
    const [staffList, total] = await qb.getManyAndCount();
    const context = await this.context(staffList, from, to);
    const items = staffList.map((staff) => {
      const { days, totals } = this.compute(staff, context, from, to, false);
      return {
        staffId: staff.id,
        employeeNo: staff.employeeNo,
        fullName: staff.fullName,
        planName: this.planOf(staff)?.name ?? null,
        days: Object.fromEntries(days.map((day) => [day.date, day.status])),
        presentDays: totals.presentDays,
        absentDays: totals.absentDays,
        lateDays: days.filter((day) => day.status === 'late').length,
        workSeconds: totals.workSeconds,
      };
    });
    return { month, days: dateRange(from, to), items, total, page: window.page, limit: window.limit };
  }

  private planOf(staff: Staff): (CalcPlan & { name: string }) | null {
    const terms = this.central.termsOf(staff.uid);
    return terms ? terms.plan : (staff.plan ?? null);
  }

  /** Reja, jarima va ruxsatlar: NYFF markazidan (bo'lsa) yoki shu yerdagi jadvallardan. */
  private compute(staff: Staff, context: Context, from: string, to: string, includeLeave: boolean): CalcResult {
    const terms: StaffTerms | null = this.central.termsOf(staff.uid);
    return calculate({
      staff: {
        salary: staff.salary,
        overtimeRate: staff.overtimeRate,
        overtimeType: staff.overtimeType,
        penaltyEnabled: (terms ?? staff).penaltyEnabled,
      },
      plan: this.planOf(staff),
      events: context.events.get(staff.id) ?? [],
      leaves: (terms ? terms.leaves : context.leaves.get(staff.id)) ?? [],
      penalties: context.penalties,
      dateFrom: from,
      dateTo: to,
      includeLeave,
      today: today(),
      // "Ishga kirgan sana" maydoni yo'q — tizimga qo'shilgan kun ishlatiladi
      activeFrom: localDate(staff.createdAt),
      activeTo: staff.status === 'dismissed' ? staff.dismissedAt : null,
    });
  }

  /** Hisob uchun ma'lumotlar bir martada: hodisalar (tungi smena uchun ±1 kun), ruxsatlar, jarimalar. */
  private async context(staffList: Staff[], from: string, to: string): Promise<Context> {
    const ids = staffList.map((staff) => staff.id);
    const [events, leaves, penalties] = await Promise.all([
      this.events.findForStaff(ids, addDays(from, -1), addDays(to, 1)),
      ids.length
        ? this.leaves
            .createQueryBuilder('l')
            .where('l.staffId IN (:...ids)', { ids })
            .andWhere(
              new Brackets((w) => {
                w.where("l.type = 'days' AND l.dateFrom <= :to AND l.dateTo >= :from", { from, to })
                  // tungi smena oldingi kundan ochilgan bo'lishi mumkin
                  .orWhere("l.type = 'hours' AND l.date BETWEEN :before AND :to", { before: addDays(from, -1), to });
              }),
            )
            .getMany()
        : Promise.resolve([] as Leave[]),
      this.penalties.find(),
    ]);
    return {
      events: group<CalcEvent & { staffId: number | null }>(events, (e) => e.staffId as number),
      leaves: group(leaves, (l) => l.staffId),
      penalties,
    };
  }

  private activeStaff() {
    return this.staff.find({ where: { status: 'active' }, relations: { plan: true }, order: { employeeNo: 'ASC' } });
  }

  private checkRange(from: string, to: string, maxDays = MAX_RANGE_DAYS) {
    if (from > to) throw new BadRequestException(["Boshlanish sanasi tugash sanasidan keyin bo'lmasligi kerak"]);
    if (dateRange(from, to).length > maxDays) throw new BadRequestException([`Oraliq ${maxDays} kundan oshmasligi kerak`]);
  }
}
