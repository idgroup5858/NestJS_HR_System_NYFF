/**
 * Davomat va oylik hisoblagichi — sof funksiyalar (baza yo'q), unit testlar bilan.
 * Qoidalar eski tizimdan olingan (PLAN.md §5): segmentlarni juftlash, kechikish/erta ketish,
 * oylik/kunlik/soatbay hisob, jarima chegaralari, qo'shimcha ish, ruxsatlar.
 * Juftlash qoidalari markazdagi hisoblagich bilan bir xil (`NestJS_NYFF/src/domain/hr-attendance.ts`): biri
 * o'zgarsa — ikkinchisi ham. Faqat markazda: stavka tarixi, qo'lda yozilgan vaqt, hozir ishda turganning puli.
 */
import {
  isOpening,
  type AttendanceStatus,
  type DayStatus,
  type LeaveType,
  type OvertimeType,
  type PayType,
  type PenaltyKind,
  type Shift,
} from '../common/enums';
import { addDays, dateRange, isoWeekday, monthBounds, timeToSeconds } from '../common/time';

export interface CalcEvent {
  id: number | null;
  occurredAt: Date;
  date: string;
  time: string;
  status: AttendanceStatus;
  label: string | null;
}

export interface CalcPlan {
  shift: Shift;
  payType: PayType;
  checkIn: string | null;
  checkOut: string | null;
  breakStart: string | null;
  breakEnd: string | null;
  overtimeIn: string | null;
  overtimeOut: string | null;
  checkPenalty: boolean;
  breakPenalty: boolean;
  overtimePenalty: boolean;
  workDays: number[];
}

export interface CalcLeave {
  id: number;
  type: LeaveType;
  dateFrom: string | null;
  dateTo: string | null;
  date: string | null;
  timeFrom: string | null;
  timeTo: string | null;
  comment: string | null;
}

export interface CalcStaff {
  salary: number;
  overtimeRate: number;
  overtimeType: OvertimeType;
  penaltyEnabled: boolean;
}

export interface CalcPenalty {
  payType: PayType;
  thresholdMinutes: number;
  amount: number;
  kind: PenaltyKind;
}

export interface CalcInput {
  staff: CalcStaff;
  plan: CalcPlan | null;
  /** Kamida [dateFrom − 1, dateTo + 1] oralig'idagi hodisalar (tungi smena uchun). Tartib ahamiyatsiz. */
  events: CalcEvent[];
  leaves: CalcLeave[];
  penalties: CalcPenalty[];
  dateFrom: string;
  dateTo: string;
  includeLeave: boolean;
  today: string;
  /**
   * Xodim tizimda bo'lgan davr (qo'shilgan kun / ishdan bo'shatilgan kun). Bu davrdan tashqaridagi
   * hodisasiz kunlar "kelmadi" emas va ish kunlari / reja vaqtiga kirmaydi.
   */
  activeFrom?: string | null;
  activeTo?: string | null;
}

export interface EventRef {
  eventId: number | null;
  time: string;
  status: AttendanceStatus;
  label: string | null;
}

export interface Segment {
  in: EventRef | null;
  out: EventRef | null;
  planIn: string | null;
  planOut: string | null;
  lateSeconds: number;
  earlySeconds: number;
  workSeconds: number;
  isOvertime: boolean;
  isLeave: boolean;
}

export interface AttendanceDay {
  date: string;
  isWorkDay: boolean;
  status: DayStatus;
  leave: { id: number; type: LeaveType; comment: string | null } | null;
  segments: Segment[];
  events: EventRef[];
  firstIn: string | null;
  lastOut: string | null;
  workSeconds: number;
  penaltySeconds: number;
  overtimeSeconds: number;
}

export interface Totals {
  workSeconds: number;
  normalSeconds: number;
  overtimeSeconds: number;
  penaltySeconds: number;
  planSeconds: number;
  overtimeCount: number;
  workDays: number;
  presentDays: number;
  absentDays: number;
}

export interface SalaryCalc {
  mode: 'calculated' | 'fixed';
  hourlyRate: number;
  earned: number;
  planAmount: number;
  normalAmount: number;
  penaltyAmount: number;
  overtimeAmount: number;
  total: number;
}

export interface CalcResult {
  days: AttendanceDay[];
  totals: Totals;
  salary: SalaryCalc;
}

type PlanTimeField = 'checkIn' | 'checkOut' | 'breakStart' | 'breakEnd' | 'overtimeIn' | 'overtimeOut';
type PenaltyField = 'checkPenalty' | 'breakPenalty' | 'overtimePenalty';

/** Hodisa → reja vaqti va jarima bayrog'i (PLAN.md §5.2). */
const RULES: Record<AttendanceStatus, { plan: PlanTimeField; penalty: PenaltyField }> = {
  checkIn: { plan: 'checkIn', penalty: 'checkPenalty' },
  checkOut: { plan: 'checkOut', penalty: 'checkPenalty' },
  breakOut: { plan: 'breakStart', penalty: 'breakPenalty' },
  breakIn: { plan: 'breakEnd', penalty: 'breakPenalty' },
  overtimeIn: { plan: 'overtimeIn', penalty: 'overtimePenalty' },
  overtimeOut: { plan: 'overtimeOut', penalty: 'overtimePenalty' },
};

const HALF_DAY = 43_200;
const DAY = 86_400;
/** Tugmasiz hodisalarni juftlashda oldingi hodisa shu oraliqda bo'lsa hisobga olinadi. */
const PAIR_WINDOW_MS = 16 * 3600_000;
/**
 * Kirgandan keyin shuncha vaqt o'tsa — «Chiqish» bosilmagan: keyingi kungi chiqish bilan ulanib ketmasin. Rejadagi ish
 * vaqti 12 soatdan uzun bo'lsa — undan yana 4 soat.
 */
const MAX_SHIFT = 16 * 3600;
const OVER_PLAN = 4 * 3600;
/** Shu vaqt ichida o'sha tugma yana bosilsa — takror (terminal ikki marta tanigan), hisobga olinmaydi. */
const REPEAT = 600;

/** Farqni (−12h, +12h] oralig'iga keltiradi — yarim tun atrofidagi vaqtlar uchun. */
function normalize(diff: number): number {
  if (diff > HALF_DAY) return diff - DAY;
  if (diff <= -HALF_DAY) return diff + DAY;
  return diff;
}

export function isWorkDay(plan: CalcPlan, date: string): boolean {
  return plan.workDays.includes(isoWeekday(date));
}

export function dailyPlanSeconds(plan: CalcPlan): number {
  if (!plan.checkIn || !plan.checkOut) return 0;
  let diff = timeToSeconds(plan.checkOut) - timeToSeconds(plan.checkIn);
  if (diff < 0) diff += DAY;
  return diff;
}

export function countWorkDays(plan: CalcPlan, from: string, to: string): number {
  return dateRange(from, to).filter((date) => isWorkDay(plan, date)).length;
}

const maxShiftSeconds = (plan: CalcPlan | null): number =>
  Math.max(MAX_SHIFT, plan ? dailyPlanSeconds(plan) + OVER_PLAN : 0);

const secondsBetween = (from: Date, to: Date): number => Math.round((to.getTime() - from.getTime()) / 1000);

/**
 * Terminal holat yubormagan hodisalar uchun samarali holat: oldingi hodisa 16 soat ichida
 * bo'lib, u "kirish" turida bo'lsa — chiqish, aks holda kirish. Hodisalar vaqt bo'yicha saralangan bo'lishi shart.
 */
export function resolveStatuses(
  events: { occurredAt: Date; rawStatus: AttendanceStatus | null }[],
): AttendanceStatus[] {
  const result: AttendanceStatus[] = [];
  events.forEach((event, index) => {
    if (event.rawStatus) {
      result.push(event.rawStatus);
      return;
    }
    const previous = index > 0 ? events[index - 1] : null;
    const recent = previous && event.occurredAt.getTime() - previous.occurredAt.getTime() <= PAIR_WINDOW_MS;
    result.push(recent && isOpening(result[index - 1]) ? 'checkOut' : 'checkIn');
  });
  return result;
}

interface WorkSegment extends Segment {
  date: string;
  inAt: Date | null;
  outAt: Date | null;
  penaltyIn: boolean;
  penaltyOut: boolean;
}

const toRef = (event: CalcEvent): EventRef => ({
  eventId: event.id,
  time: event.time,
  status: event.status,
  label: event.label,
});

function daysLeaveFor(leaves: CalcLeave[], date: string): CalcLeave | null {
  return leaves.find((l) => l.type === 'days' && l.dateFrom && l.dateTo && l.dateFrom <= date && date <= l.dateTo) ?? null;
}

function hoursLeaveFor(leaves: CalcLeave[], date: string): CalcLeave | null {
  return leaves.find((l) => l.type === 'hours' && l.date === date) ?? null;
}

/** Hodisalarni segmentlarga juftlash (PLAN.md §5.2). */
function pairSegments(input: CalcInput): WorkSegment[] {
  const { plan, staff, leaves } = input;
  const shift: Shift = plan?.shift ?? 'full';
  const maxShift = maxShiftSeconds(plan);
  const sorted = [...input.events].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  const segments: WorkSegment[] = [];
  /** faqat oxirgi kirish yopiladi: undan oldingisi yopilmagan bo'lsa — «Chiqish» bosilmagan */
  let current: WorkSegment | null = null;
  let previous: CalcEvent | null = null;

  for (const event of sorted) {
    const opening = isOpening(event.status);
    const rule = RULES[event.status];
    let skipped = false;

    if (plan) {
      // Reja bo'yicha hisob: rejada vaqti yo'q tugma va dam olish kunidagi hodisa hisobga olinmaydi
      if (!plan[rule.plan]) continue;
      const workDay = isWorkDay(plan, event.date);
      const prevWorkDay = shift !== 'day' && isWorkDay(plan, addDays(event.date, -1));
      if (!opening && !workDay && !prevWorkDay) continue;
      // To'liq kunlik ruxsatda ham real hodisalar hisobga olinmaydi (eski tizimdagidek). Baribir kelgan bo'lsa — jufti
      // topiladi, lekin hisobga kirmaydi: «Chiqish» i oldingi smenani yopib qo'ymasin
      skipped = opening && (!workDay || daysLeaveFor(leaves, event.date) !== null);
    }

    const repeated: boolean =
      previous?.status === event.status && secondsBetween(previous.occurredAt, event.occurredAt) <= REPEAT;
    if (!skipped) previous = event;
    if (repeated) continue;

    const planTime = plan ? plan[rule.plan] : null;
    const penalty = Boolean(plan && staff.penaltyEnabled && plan[rule.penalty]);
    const hoursLeave = hoursLeaveFor(leaves, event.date);

    if (opening) {
      current = {
        date: event.date,
        in: toRef(event),
        out: null,
        inAt: event.occurredAt,
        outAt: null,
        planIn: planTime,
        planOut: null,
        // Soatlik ruxsat kuni kirish/chiqish jarimasi hisoblanmaydi
        penaltyIn: penalty && !(hoursLeave && event.status === 'checkIn'),
        penaltyOut: false,
        lateSeconds: 0,
        earlySeconds: 0,
        workSeconds: 0,
        isOvertime: event.status === 'overtimeIn',
        isLeave: false,
      };
      if (!skipped) segments.push(current);
      continue;
    }

    const yesterday = addDays(event.date, -1);
    const open: WorkSegment | null =
      current &&
      (current.date === event.date || (shift !== 'day' && current.date === yesterday)) &&
      secondsBetween(current.inAt!, event.occurredAt) <= maxShift
        ? current
        : null;
    current = null;
    const closeLeave = open ? hoursLeaveFor(leaves, open.date) : hoursLeave;
    const penaltyOut = penalty && !(closeLeave && event.status === 'checkOut');

    if (open) {
      open.out = toRef(event);
      open.outAt = event.occurredAt;
      open.planOut = planTime;
      open.penaltyOut = penaltyOut;
    } else {
      // Kirishsiz chiqish — faqat ko'rsatiladi, vaqt hisoblanmaydi
      segments.push({
        date: event.date,
        in: null,
        out: toRef(event),
        inAt: null,
        outAt: event.occurredAt,
        planIn: null,
        planOut: planTime,
        penaltyIn: false,
        penaltyOut,
        lateSeconds: 0,
        earlySeconds: 0,
        workSeconds: 0,
        isOvertime: false,
        isLeave: false,
      });
    }
  }

  for (const segment of segments) {
    if (segment.in && segment.penaltyIn && segment.planIn) {
      segment.lateSeconds = Math.max(0, normalize(timeToSeconds(segment.in.time) - timeToSeconds(segment.planIn)));
    }
    if (segment.out && segment.penaltyOut && segment.planOut) {
      segment.earlySeconds = Math.max(0, -normalize(timeToSeconds(segment.out.time) - timeToSeconds(segment.planOut)));
    }
    if (segment.inAt && segment.outAt) {
      segment.workSeconds = secondsBetween(segment.inAt, segment.outAt);
    }
  }
  return segments;
}

function leaveSegment(plan: CalcPlan, date: string): WorkSegment {
  const checkIn = plan.checkIn ?? '00:00';
  const checkOut = plan.checkOut ?? '00:00';
  return {
    date,
    in: { eventId: null, time: `${checkIn}:00`, status: 'checkIn', label: null },
    out: { eventId: null, time: `${checkOut}:00`, status: 'checkOut', label: null },
    inAt: null,
    outAt: null,
    planIn: checkIn,
    planOut: checkOut,
    penaltyIn: false,
    penaltyOut: false,
    lateSeconds: 0,
    earlySeconds: 0,
    workSeconds: dailyPlanSeconds(plan),
    isOvertime: false,
    isLeave: true,
  };
}

const isComplete = (segment: Segment) => Boolean(segment.in && segment.out);

const stripSegment = ({ date: _date, inAt: _inAt, outAt: _outAt, penaltyIn: _pi, penaltyOut: _po, ...segment }: WorkSegment): Segment =>
  segment;

export function calculate(input: CalcInput): CalcResult {
  const { plan, leaves, dateFrom, dateTo, includeLeave, today } = input;
  const segments = pairSegments(input);
  const dates = dateRange(dateFrom, dateTo);

  if (plan) {
    for (const date of dates) {
      if (isWorkDay(plan, date) && daysLeaveFor(leaves, date)) segments.push(leaveSegment(plan, date));
    }
  }

  const totals: Totals = {
    workSeconds: 0,
    normalSeconds: 0,
    overtimeSeconds: 0,
    penaltySeconds: 0,
    planSeconds: 0,
    overtimeCount: 0,
    workDays: 0,
    presentDays: 0,
    absentDays: 0,
  };

  const days: AttendanceDay[] = dates.map((date) => {
    const daySegments = segments
      .filter((segment) => segment.date === date)
      .sort((a, b) => (a.in?.time ?? a.out?.time ?? '').localeCompare(b.in?.time ?? b.out?.time ?? ''));
    const dayEvents = input.events
      .filter((event) => event.date === date)
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

    let workSeconds = 0;
    let penaltySeconds = 0;
    let overtimeSeconds = 0;
    for (const segment of daySegments) {
      if (!isComplete(segment)) continue;
      if (segment.isLeave && !includeLeave) continue;
      workSeconds += segment.workSeconds;
      if (segment.isOvertime) {
        overtimeSeconds += segment.workSeconds;
        totals.overtimeCount++;
      }
      if (!segment.isLeave) penaltySeconds += segment.lateSeconds + segment.earlySeconds;
    }

    const workDay = plan ? isWorkDay(plan, date) : false;
    const daysLeave = plan && workDay ? daysLeaveFor(leaves, date) : null;
    const leave = daysLeave ?? hoursLeaveFor(leaves, date);
    const realSegments = daySegments.filter((segment) => !segment.isLeave);
    const inactive = Boolean((input.activeFrom && date < input.activeFrom) || (input.activeTo && date > input.activeTo));

    let status: DayStatus;
    if (date > today) status = 'future';
    else if (inactive && dayEvents.length === 0) status = 'inactive';
    else if (!plan) status = dayEvents.length > 0 ? 'present' : 'noPlan';
    else if (!workDay) status = 'dayOff';
    else if (daysLeave) status = 'leave';
    else if (realSegments.length > 0) status = realSegments.some((s) => s.lateSeconds > 0) ? 'late' : 'present';
    else status = 'absent';

    if (workDay && !inactive) totals.workDays++;
    if (status === 'present' || status === 'late') totals.presentDays++;
    if (status === 'absent') totals.absentDays++;
    totals.workSeconds += workSeconds;
    totals.penaltySeconds += penaltySeconds;
    totals.overtimeSeconds += overtimeSeconds;

    // Segmentlar bo'yicha: tungi smenada chiqish ertasi kuni bo'lsa ham shu kunga tegishli.
    // "Ketdi" — faqat oxirgi segment yopilgan bo'lsa (tushlikdan qaytgan odam "ketgan" emas).
    let firstIn: string | null;
    let lastOut: string | null;
    if (realSegments.length > 0) {
      firstIn = realSegments.find((segment) => segment.in)?.in?.time ?? null;
      lastOut = realSegments[realSegments.length - 1].out?.time ?? null;
    } else {
      const last = dayEvents[dayEvents.length - 1];
      firstIn = dayEvents.find((event) => isOpening(event.status))?.time ?? null;
      lastOut = last && !isOpening(last.status) ? last.time : null;
    }

    return {
      date,
      isWorkDay: workDay,
      status,
      leave: leave ? { id: leave.id, type: leave.type, comment: leave.comment } : null,
      segments: daySegments.map(stripSegment),
      events: dayEvents.map(toRef),
      firstIn,
      lastOut,
      workSeconds,
      penaltySeconds,
      overtimeSeconds,
    };
  });

  totals.normalSeconds = totals.workSeconds - totals.overtimeSeconds;
  totals.planSeconds = plan ? totals.workDays * dailyPlanSeconds(plan) : 0;

  return { days, totals, salary: calculateSalary(input, totals) };
}

/** Jarima: chegarasi jami kechikishdan oshmaydigan eng katta qoida (PLAN.md §5.4). */
export function penaltyAmount(input: Pick<CalcInput, 'penalties' | 'staff'>, payType: PayType, penaltySeconds: number) {
  if (penaltySeconds <= 0) return 0;
  const minutes = penaltySeconds / 60;
  const rule = input.penalties
    .filter((penalty) => penalty.payType === payType)
    .sort((a, b) => b.thresholdMinutes - a.thresholdMinutes)
    .find((penalty) => minutes >= penalty.thresholdMinutes);
  if (!rule) return 0;
  return rule.kind === 'percent' ? (input.staff.salary * rule.amount) / 100 : rule.amount;
}

export function calculateSalary(input: CalcInput, totals: Totals): SalaryCalc {
  const { staff, plan } = input;
  const zero: SalaryCalc = {
    mode: plan ? 'calculated' : 'fixed',
    hourlyRate: 0,
    earned: 0,
    planAmount: 0,
    normalAmount: 0,
    penaltyAmount: 0,
    overtimeAmount: 0,
    total: 0,
  };
  // Rejasiz xodim — qat'iy oylik (direktorlar)
  if (!plan) return { ...zero, earned: staff.salary, total: staff.salary };
  if (staff.salary <= 0) return zero;

  const dailyHours = dailyPlanSeconds(plan) / 3600;
  let hourlyRate: number;
  if (plan.payType === 'monthly') {
    const month = monthBounds(input.dateFrom.slice(0, 7));
    const monthWorkDays = countWorkDays(plan, month.from, month.to) || 1;
    hourlyRate = staff.salary / (monthWorkDays * dailyHours || 1);
  } else if (plan.payType === 'daily') {
    hourlyRate = staff.salary / (dailyHours || 1);
  } else {
    hourlyRate = staff.salary;
  }

  const penalty = penaltyAmount(input, plan.payType, totals.penaltySeconds);
  let overtime = 0;
  if (totals.overtimeSeconds > 0 && staff.overtimeRate > 0) {
    overtime =
      staff.overtimeType === 'bonus'
        ? staff.overtimeRate * totals.overtimeCount
        : (totals.overtimeSeconds / 3600) * staff.overtimeRate;
  }

  const earned = hourlyRate * (totals.workSeconds / 3600);
  const round = Math.round;
  return {
    mode: 'calculated',
    hourlyRate: round(hourlyRate),
    earned: round(earned),
    planAmount: round(hourlyRate * (totals.planSeconds / 3600)),
    normalAmount: round(hourlyRate * (totals.normalSeconds / 3600) - penalty),
    penaltyAmount: round(penalty),
    overtimeAmount: round(overtime),
    total: round(earned - penalty + overtime),
  };
}
