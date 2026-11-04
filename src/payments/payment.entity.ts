import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { bigintNumber } from '../common/columns';
import type { PaymentMethod, PaymentType } from '../common/enums';
import { Staff } from '../staff/staff.entity';

@Entity('payments')
@Index(['staffId', 'date'])
export class Payment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  staffId: number;

  @ManyToOne(() => Staff, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staffId' })
  staff: Staff;

  @Column({ type: 'varchar', length: 10 })
  type: PaymentType;

  @Column('bigint', { transformer: bigintNumber })
  amount: number;

  @Column({ type: 'varchar', length: 10 })
  method: PaymentMethod;

  @Column({ type: 'varchar', length: 500, nullable: true })
  comment: string | null;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'varchar', length: 8 })
  time: string;

  /** To'lov paytidagi xodim oyligi (Telegram xabari va tarix uchun). */
  @Column('bigint', { default: 0, transformer: bigintNumber })
  salarySnapshot: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
