import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { bigintNumber } from '../common/columns';
import type { Gender, OvertimeType, StaffStatus } from '../common/enums';
import { Plan } from '../plans/plan.entity';

@Entity('staff')
export class Staff {
  @PrimaryGeneratedColumn()
  id: number;

  /** Doimiy belgi — NYFF markazi xodimni shu bilan taniydi (tabel raqami va ism o'zgarishi mumkin). */
  @Index({ unique: true })
  @Column({ type: 'uuid' })
  @Generated('uuid')
  uid: string;

  /** Tabel raqami — terminaldagi `employeeNo` bilan bir xil. */
  @Index({ unique: true })
  @Column({ type: 'int' })
  employeeNo: number;

  @Column({ length: 100 })
  firstName: string;

  @Column({ length: 100 })
  lastName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  middleName: string | null;

  @Column({ type: 'date', nullable: true })
  birthDate: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  gender: Gender | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address: string | null;

  /** Rejaga qarab: oylik / kunlik / soatlik stavka. Rejasiz xodimda — qat'iy oylik. */
  @Column('bigint', { default: 0, transformer: bigintNumber })
  salary: number;

  @Column('bigint', { default: 0, transformer: bigintNumber })
  overtimeRate: number;

  @Column({ type: 'varchar', length: 10, default: 'hourly' })
  overtimeType: OvertimeType;

  @Column({ type: 'int', nullable: true })
  planId: number | null;

  @ManyToOne(() => Plan, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'planId' })
  plan: Plan | null;

  /** Rejasiz xodimda doim false. */
  @Column({ default: false })
  penaltyEnabled: boolean;

  /** O'chirilsa kelib-ketish xabarlari Telegramga yuborilmaydi (direktorlar uchun). */
  @Column({ default: true })
  telegramNotify: boolean;

  /** Shaxsiy Telegram havolasi kodi: `?start=S-<token>`. */
  @Index({ unique: true })
  @Column({ length: 32 })
  telegramToken: string;

  /** Rasm bazada (`staff_photos`) bormi — ro'yxatlar baytlarni yuklamasdan bilishi uchun. */
  @Column({ default: false })
  hasPhoto: boolean;

  /** Rasm yangilanganda oshadi — UI kesh uchun `?v=` qo'shadi. */
  @Column({ type: 'int', default: 0 })
  photoVersion: number;

  @Column({ type: 'varchar', length: 10, default: 'active' })
  status: StaffStatus;

  @Column({ type: 'date', nullable: true })
  dismissedAt: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  get fullName(): string {
    return [this.lastName, this.firstName, this.middleName].filter(Boolean).join(' ');
  }
}
