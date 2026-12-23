import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { AttendanceStatus, EventSource } from '../common/enums';
import { Device } from '../devices/device.entity';
import { Staff } from '../staff/staff.entity';

/**
 * Terminaldan kelgan xom hodisa. Davomat har safar shulardan hisoblanadi, shuning uchun
 * hodisa kechikib yoki aralash tartibda kelsa ham natija to'g'ri chiqadi.
 * Dublikat kaliti — qurilma + tabel raqami + vaqt: push va sinxron bir hodisani ikki marta olib kelsa ham,
 * `serialNo` kelmasa yoki terminal jurnali tozalanib qaytadan boshlansa ham to'g'ri ishlaydi.
 */
@Entity('access_events')
@Index(['deviceId', 'employeeNo', 'occurredAt'], { unique: true })
@Index(['staffId', 'occurredAt'])
@Index(['date'])
@Index('IDX_access_events_unsent', ['occurredAt'], { where: '"nyffSent" = false AND "ignored" = false' })
export class AccessEvent {
  @PrimaryGeneratedColumn()
  id: number;

  /** Qurilma o'chirilsa hodisalar (davomat tarixi) saqlanib qoladi. */
  @Column({ type: 'int', nullable: true })
  deviceId: number | null;

  @ManyToOne(() => Device, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'deviceId' })
  device: Device | null;

  /** Qurilma o'chirilgandan keyin ham ro'yxatda ko'rinadi. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  deviceName: string | null;

  @Column({ type: 'bigint', transformer: { to: (v: number) => v, from: (v: string) => Number(v) } })
  serialNo: number;

  @Column({ type: 'timestamptz' })
  occurredAt: Date;

  /** Toshkent bo'yicha sana va vaqt (hisob-kitob va filtrlar uchun). */
  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'varchar', length: 8 })
  time: string;

  @Column({ length: 32 })
  employeeNo: string;

  @Column({ type: 'int', nullable: true })
  staffId: number | null;

  @ManyToOne(() => Staff, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'staffId' })
  staff: Staff | null;

  /** Terminal yuborgan holat (tugmalar o'chiq bo'lsa null). */
  @Column({ type: 'varchar', length: 16, nullable: true })
  rawStatus: AttendanceStatus | null;

  /** Samarali holat: tugmasiz hodisalar navbat bilan kirish/chiqish deb aniqlanadi. */
  @Column({ type: 'varchar', length: 16 })
  status: AttendanceStatus;

  /**
   * Hisobga olinmaydi: terminal tugma rejimida, lekin tugma bosilmagan (`isIgnoredEvent`). Tarixda (Hodisalar
   * ro'yxatida) ko'rinadi, lekin davomat, oylik va Telegramga ta'sir qilmaydi. Hodisa kelgan paytda belgilanadi.
   */
  @Column({ type: 'boolean', default: false })
  ignored: boolean;

  @Column({ type: 'varchar', length: 64, nullable: true })
  label: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  name: string | null;

  @Column({ type: 'varchar', length: 8 })
  source: EventSource;

  /** Terminaldagi surat manzili. Suratning o'zi saqlanmaydi — faqat Telegram xabari bilan yuboriladi. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  pictureUrl: string | null;

  /** NYFF markaziga (HR davomat) yuborilganmi — holati qayta aniqlansa yana yuboriladi. */
  @Column({ default: false })
  nyffSent: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
