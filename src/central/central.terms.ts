import type { CalcLeave, CalcPlan } from '../attendance/calculator';
import type {
  AttendanceStatus,
  LeaveType,
  OvertimeType,
  PaymentMethod,
  PaymentType,
  PayType,
  PenaltyKind,
  Shift,
  StaffStatus,
} from '../common/enums';

/**
 * HR davomat NYFF markazida (2026-12-22) — almashinuv shakllari va sof qoidalar (testlar `central.terms.spec.ts` da).
 * Shartnoma: NYFF `API.md` 16-bo'lim.
 */

/** Markazga: xodimning o'zi (rasm, telefon, manzil yuborilmaydi). To'liq ro'yxat, faqat o'zgarganda. */
export interface HrStaffRow {
  uid: string;
  employeeNo: number;
  firstName: string;
  lastName: string;
  middleName: string | null;
  status: StaffStatus;
  dismissedAt: string | null;
  addedAt: string;
}

/** Markazga: terminaldan o'tish (surat yo'q). */
export interface HrEventRow {
  uid: string;
  occurredAt: string;
  status: AttendanceStatus;
  label: string | null;
}

export interface CentralPlan extends CalcPlan {
  id: string;
  name: string;
}

/** Markazdan: davomatni ko'rsatish uchun reja va ruxsatlar. Oylik summasi kelmaydi. */
export interface HrTerms {
  plans: CentralPlan[];
  staff: { uid: string; planId: string | null; penaltyEnabled: boolean }[];
  leaves: ({ uid: string } & Omit<CalcLeave, 'id'>)[];
}

export interface HrSyncBody {
  staffHash: string;
  staff?: HrStaffRow[];
  events: HrEventRow[];
  /** oldingi javobdagi `seq` */
  seq: number;
  revision?: string;
}

export interface HrSyncAnswer {
  /** bu yerdagi oylik, reja va to'lovlar markazga hali ko'chirilmagan */
  needImport: boolean;
  /** markazdagi ro'yxat boshqa — to'liq yuborilsin */
  needStaff: boolean;
  /** markaz tanimagan xodimlar — ularning o'tishlari saqlanmadi */
  unknown: string[];
  /** markaz oldin yuborilganlarni yo'qotgan (zaxiradan tiklangan yoki tozalangan) — hamma o'tish qayta yuborilsin */
  needEvents: boolean;
  /** markaz o'tishlarni necha marta yozgan — keyingi so'rovda qaytariladi */
  seq: number;
  revision: string;
  terms?: HrTerms;
}

/** Bir martalik ko'chirish: shu paytgacha exe'da yuritilgan oylik ma'lumotlari. */
export interface HrImportBody {
  staff: HrStaffRow[];
  plans: ({ ref: number; name: string } & CalcPlan)[];
  penalties: { payType: PayType; thresholdMinutes: number; amount: number; kind: PenaltyKind }[];
  terms: {
    uid: string;
    salary: number;
    overtimeRate: number;
    overtimeType: OvertimeType;
    planRef: number | null;
    penaltyEnabled: boolean;
  }[];
  leaves: ({ uid: string; type: LeaveType; createdAt: string } & Omit<CalcLeave, 'id' | 'type'>)[];
  payments: {
    uid: string;
    type: PaymentType;
    amount: number;
    method: PaymentMethod;
    comment: string | null;
    date: string;
    time: string;
    salarySnapshot: number;
    createdAt: string;
  }[];
}

/** Bu yerda oylik yuritilmagan (yangi o'rnatilgan dastur) — ko'chiradigan narsa yo'q. */
export const isEmptyImport = ({ plans, penalties, leaves, payments, terms }: HrImportBody): boolean =>
  [plans, penalties, leaves, payments].every((rows) => rows.length === 0) &&
  terms.every(({ salary, overtimeRate }) => salary === 0 && overtimeRate === 0);

/** Bitta xodimning markazdagi shartlari. */
export interface StaffTerms {
  plan: CentralPlan | null;
  penaltyEnabled: boolean;
  leaves: CalcLeave[];
}

/** Xodim bo'yicha tez topish uchun. */
export function indexTerms(terms: HrTerms): Map<string, StaffTerms> {
  const plans = new Map(terms.plans.map((plan) => [plan.id, plan]));
  const index = new Map<string, StaffTerms>();
  for (const { uid, planId, penaltyEnabled } of terms.staff) {
    const plan = (planId && plans.get(planId)) || null;
    index.set(uid, { plan, penaltyEnabled: penaltyEnabled && plan !== null, leaves: [] });
  }
  for (const { uid, ...leave } of terms.leaves) index.get(uid)?.leaves.push({ ...leave, id: 0 });
  return index;
}

/** Bazada saqlangan nusxa (`hr.central`): internet yo'q paytda ham amal qiladi. Buzilgan bo'lsa — markazdan qayta olinadi. */
export function parseSavedTerms(value: string | null): { revision: string; terms: HrTerms } | null {
  if (!value) return null;
  try {
    const saved = JSON.parse(value) as { revision: string; terms: HrTerms };
    const { plans, staff, leaves } = saved.terms;
    return typeof saved.revision === 'string' && [plans, staff, leaves].every(Array.isArray) ? saved : null;
  } catch {
    return null;
  }
}

/** Ekranga rejaning qisqa ko'rinishi: `id: 0` — bu yerdagi rejalar ro'yxatida yo'q. */
export const planBrief = ({ name, shift, payType }: { name: string; shift: Shift; payType: PayType }) => ({
  id: 0,
  name,
  shift,
  payType,
});
export const planView = (plan: CentralPlan) => ({ ...plan, id: 0 });
