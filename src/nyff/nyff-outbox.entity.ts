import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { NyffStatus } from './nyff.logic';

/**
 * NYFF markaziga yuborilishi kerak bo'lgan Kirish / Chiqish hodisalari navbati. Bazada turadi — internet yo'q yoki
 * dastur qayta ishga tushsa ham yo'qolmaydi; markaz qabul qilgach o'chiriladi, 24 soatdan eskisi yuborilmay o'chadi.
 * Hodisaning o'zi (`access_events`) HR'da qoladi — bu faqat yuborish uchun nusxa (rasm, ism yo'q).
 */
@Entity('nyff_outbox')
@Index('IDX_nyff_outbox_nextAttemptAt', ['nextAttemptAt'])
export class NyffOutbox {
  @PrimaryGeneratedColumn({ primaryKeyConstraintName: 'PK_nyff_outbox' })
  id: number;

  /** Tabel raqami — terminaldagi `employeeNo` (NYFF'da kassirning shu filialdagi tabel raqami bilan solishtiriladi). */
  @Column({ length: 32 })
  employeeNo: string;

  /** Terminalda o'tilgan vaqt. */
  @Column({ type: 'timestamptz' })
  occurredAt: Date;

  /** Terminalda bosilgan tugma: `checkIn` (Kirish) yoki `checkOut` (Chiqish). */
  @Column({ type: 'varchar', length: 16 })
  status: NyffStatus;

  /** Terminal nomi ("Qurilmalar" dagi). */
  @Column({ type: 'varchar', length: 100, default: '' })
  device: string;

  /** Muvaffaqiyatsiz urinishlar soni. */
  @Column({ type: 'int', default: 0 })
  attempts: number;

  /** Shu vaqtdan oldin qayta yuborilmaydi (xatodan keyin kutish). */
  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
