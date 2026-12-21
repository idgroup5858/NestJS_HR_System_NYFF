import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AttendanceStatus, EventSource, LeaveType, PaymentMethod, PaymentType } from '../common/enums';
import { AccessEvent } from '../events/access-event.entity';
import { Payment } from '../payments/payment.entity';
import type { Staff } from '../staff/staff.entity';
import { shouldNotifyEvent } from './event-mode';
import { escapeHtml } from './telegram.api';
import { TelegramSubscriber } from './telegram.entities';
import { TelegramService } from './telegram.service';
import { displayDate, leaveDuration, money, paymentMethodLabel, paymentTypeLabel, statusLabel, text } from './telegram.texts';

export interface EventNotice {
  eventId: number;
  occurredAt: Date;
  staff: Staff;
  status: AttendanceStatus;
  date: string;
  time: string;
  deviceName: string | null;
  source: EventSource;
}

export interface PaymentNotice {
  staff: Staff;
  type: PaymentType;
  amount: number;
  method: PaymentMethod;
  comment: string | null;
  date: string;
  time: string;
}

export interface LeaveNotice {
  staff: Staff;
  type: LeaveType;
  dateFrom: string | null;
  dateTo: string | null;
  date: string | null;
  timeFrom: string | null;
  timeTo: string | null;
}

/** Xabar matnlarini tuzadi va kerakli obunachilarga navbatga qo'yadi. */
@Injectable()
export class TelegramNotifier {
  constructor(
    private readonly telegram: TelegramService,
    @InjectRepository(TelegramSubscriber) private readonly subscribers: Repository<TelegramSubscriber>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(AccessEvent) private readonly events: Repository<AccessEvent>,
  ) {}

  /**
   * Kelib-ketish: rahbarlar + xodimning o'zi. Xodimda "Telegram xabari" o'chiq bo'lsa yuborilmaydi.
   * "Faqat Kirish va Chiqish" rejimida tushlik va qo'shimcha ish hodisalari yuborilmaydi; "Kuniga bir marta" rejimida
   * bundan tashqari xodimning shu kundagi birinchi Kirishi va birinchi Chiqishigina yuboriladi. Tugma rejimidagi
   * terminalda tugma bosilmagan hodisa bu yerga umuman kelmaydi (`EventsService.afterIngest`).
   * Hodisa rasmi (`loadPhoto`) faqat xabar haqiqatan yuboriladigan bo'lsa olinadi va xabar bilan
   * navbatga qo'yiladi — yetkazilgach u navbatdan ham o'chiriladi.
   */
  async event(notice: EventNotice, loadPhoto: () => Promise<Buffer | null>) {
    if (!this.telegram.configured || !notice.staff.telegramNotify) return;
    const mode = this.telegram.eventMode;
    if (!shouldNotifyEvent(mode, notice.status)) return;
    if (mode === 'daily' && (await this.pressedEarlierToday(notice))) return;
    const recipients = await this.recipients(notice.staff.id, true);
    if (recipients.length === 0) return;
    const lang = this.telegram.lang;
    const lines = [
      `<b>${statusLabel(lang, notice.status)}</b>`,
      '',
      `👤 <b>${escapeHtml(notice.staff.fullName)}</b> (№ ${notice.staff.employeeNo})`,
      `📅 ${displayDate(notice.date)}   ⏰ ${notice.time}`,
    ];
    if (notice.deviceName) lines.push(`📍 ${escapeHtml(notice.deviceName)}`);
    if (notice.source === 'sync') lines.push('', `<i>${text(lang, 'synced')}</i>`);
    await this.telegram.enqueue(recipients, lines.join('\n'), await loadPhoto());
  }

  async payment(notice: PaymentNotice, removed: boolean) {
    if (!this.telegram.configured) return;
    const lang = this.telegram.lang;
    const sum = text(lang, 'sum');
    const month = notice.date.slice(0, 7);
    const [paidThisMonth, debts] = await Promise.all([
      this.sum(notice.staff.id, ['advance', 'salary'], month),
      this.sum(notice.staff.id, ['debt']),
    ]);
    const lines = [
      text(lang, removed ? 'paymentRemoved' : 'paymentAdded'),
      '',
      `👤 <b>${escapeHtml(notice.staff.fullName)}</b> (№ ${notice.staff.employeeNo})`,
      `📝 ${text(lang, 'type')}: <b>${paymentTypeLabel(lang, notice.type)}</b>`,
      `💰 ${text(lang, 'amount')}: <b>${money(notice.amount)} ${sum}</b>`,
      `🏧 ${text(lang, 'method')}: ${paymentMethodLabel(lang, notice.method)}`,
      `📅 ${displayDate(notice.date)}   ⏰ ${notice.time.slice(0, 5)}`,
      '',
      `💵 ${text(lang, 'salary')}: ${money(notice.staff.salary)} ${sum}`,
      `📈 ${text(lang, 'paidThisMonth')}: ${money(paidThisMonth)} ${sum}`,
      `📊 ${text(lang, 'debts')}: ${money(debts)} ${sum}`,
    ];
    if (notice.comment) lines.push(`💬 ${text(lang, 'comment')}: ${escapeHtml(notice.comment)}`);
    await this.telegram.enqueue(await this.recipients(notice.staff.id, true), lines.join('\n'));
  }

  /** Ruxsat — faqat xodimning o'ziga (eski tizimdagidek). */
  async leave(notice: LeaveNotice, removed: boolean) {
    if (!this.telegram.configured) return;
    const lang = this.telegram.lang;
    const isDays = notice.type === 'days';
    const from = isDays ? displayDate(notice.dateFrom ?? '') : `${displayDate(notice.date ?? '')} ${notice.timeFrom}`;
    const to = isDays ? displayDate(notice.dateTo ?? '') : `${displayDate(notice.date ?? '')} ${notice.timeTo}`;
    const duration = isDays
      ? leaveDuration(lang, 'days', notice.dateFrom ?? '', notice.dateTo ?? '')
      : leaveDuration(lang, 'hours', notice.timeFrom ?? '00:00', notice.timeTo ?? '00:00');
    const lines = [
      text(lang, removed ? 'leaveRemoved' : 'leaveGranted'),
      '',
      `👤 <b>${escapeHtml(notice.staff.fullName)}</b>`,
      `📅 ${text(lang, 'from')}: ${from}`,
      `🏁 ${text(lang, 'to')}: ${to}`,
      `⏳ ${text(lang, 'duration')}: ${duration}`,
    ];
    await this.telegram.enqueue(await this.recipients(notice.staff.id, false), lines.join('\n'));
  }

  /**
   * Xodim shu kuni (istalgan qurilmada) shu tugmani bundan oldin bosganmi — "Kuniga bir marta" rejimi uchun.
   * Hisobga olinmagan (tugmasiz) hodisalar sanalmaydi.
   */
  private pressedEarlierToday(notice: EventNotice): Promise<boolean> {
    return this.events
      .createQueryBuilder('e')
      .where('e.staffId = :staffId', { staffId: notice.staff.id })
      .andWhere('e.date = :date', { date: notice.date })
      .andWhere('e.status = :status', { status: notice.status })
      .andWhere('e.ignored = false')
      .andWhere('(e.occurredAt < :at OR (e.occurredAt = :at AND e.id < :id))', { at: notice.occurredAt, id: notice.eventId })
      .getExists();
  }

  private async recipients(staffId: number, includeManagers: boolean): Promise<string[]> {
    const rows = await this.subscribers.find({
      where: includeManagers ? [{ kind: 'manager' }, { kind: 'staff', staffId }] : [{ kind: 'staff', staffId }],
      select: { chatId: true },
    });
    return rows.map((row) => row.chatId);
  }

  private async sum(staffId: number, types: PaymentType[], month?: string): Promise<number> {
    const qb = this.payments
      .createQueryBuilder('p')
      .select('COALESCE(SUM(p.amount), 0)', 'total')
      .where('p.staffId = :staffId', { staffId })
      .andWhere('p.type IN (:...types)', { types });
    if (month) qb.andWhere("to_char(p.date, 'YYYY-MM') = :month", { month });
    const row = await qb.getRawOne<{ total: string | null }>();
    return Number(row?.total ?? 0);
  }
}
