export const SHIFTS = ['day', 'night', 'full'] as const;
export type Shift = (typeof SHIFTS)[number];

export const PAY_TYPES = ['monthly', 'daily', 'hourly'] as const;
export type PayType = (typeof PAY_TYPES)[number];

export const OVERTIME_TYPES = ['hourly', 'bonus'] as const;
export type OvertimeType = (typeof OVERTIME_TYPES)[number];

export const PENALTY_KINDS = ['fixed', 'percent'] as const;
export type PenaltyKind = (typeof PENALTY_KINDS)[number];

export const GENDERS = ['male', 'female'] as const;
export type Gender = (typeof GENDERS)[number];

export const STAFF_STATUSES = ['active', 'dismissed'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

export const ATTENDANCE_STATUSES = [
  'checkIn',
  'checkOut',
  'breakOut',
  'breakIn',
  'overtimeIn',
  'overtimeOut',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** Segment ochadigan hodisalar (qolganlari — yopadi). */
export const OPENING_STATUSES: readonly AttendanceStatus[] = ['checkIn', 'breakIn', 'overtimeIn'];

export function isOpening(status: AttendanceStatus): boolean {
  return OPENING_STATUSES.includes(status);
}

export function isAttendanceStatus(value: unknown): value is AttendanceStatus {
  return typeof value === 'string' && (ATTENDANCE_STATUSES as readonly string[]).includes(value);
}

export const LEAVE_TYPES = ['days', 'hours'] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const PAYMENT_TYPES = ['advance', 'debt', 'bonus', 'salary'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_METHODS = ['cash', 'card', 'corporate'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const EVENT_SOURCES = ['push', 'sync'] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

export const SUBSCRIBER_KINDS = ['manager', 'staff'] as const;
export type SubscriberKind = (typeof SUBSCRIBER_KINDS)[number];

export const DEVICE_SYNC_STATUSES = ['ok', 'pending', 'error'] as const;
export type DeviceSyncStatus = (typeof DEVICE_SYNC_STATUSES)[number];

/** `inactive` — xodim tizimga qo'shilishidan oldingi yoki ishdan bo'shatilganidan keyingi (hodisasiz) kun. */
export type DayStatus = 'present' | 'late' | 'absent' | 'leave' | 'dayOff' | 'future' | 'noPlan' | 'inactive';
