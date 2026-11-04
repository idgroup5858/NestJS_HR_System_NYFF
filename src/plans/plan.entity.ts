import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { PayType, Shift } from '../common/enums';

@Entity('plans')
export class Plan {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 10 })
  shift: Shift;

  @Column({ type: 'varchar', length: 10 })
  payType: PayType;

  // Vaqtlar 'HH:MM' ko'rinishida
  @Column({ type: 'varchar', length: 5, nullable: true })
  checkIn: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  checkOut: string | null;

  /** Abetga kirish (tushlik boshlanishi). */
  @Column({ type: 'varchar', length: 5, nullable: true })
  breakStart: string | null;

  /** Abetdan chiqish (tushlik tugashi). */
  @Column({ type: 'varchar', length: 5, nullable: true })
  breakEnd: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  overtimeIn: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  overtimeOut: string | null;

  @Column({ default: false })
  checkPenalty: boolean;

  @Column({ default: false })
  breakPenalty: boolean;

  @Column({ default: false })
  overtimePenalty: boolean;

  /** ISO hafta kunlari: 1 — Dushanba … 7 — Yakshanba. */
  @Column('int', { array: true, default: () => "'{1,2,3,4,5}'" })
  workDays: number[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
