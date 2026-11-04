import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { LeaveType } from '../common/enums';
import { Staff } from '../staff/staff.entity';

/** Ruxsat: `days` — sanalar oralig'i, `hours` — bir kunda soat oralig'i. */
@Entity('leaves')
@Index(['staffId'])
export class Leave {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  staffId: number;

  @ManyToOne(() => Staff, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staffId' })
  staff: Staff;

  @Column({ type: 'varchar', length: 10 })
  type: LeaveType;

  @Column({ type: 'date', nullable: true })
  dateFrom: string | null;

  @Column({ type: 'date', nullable: true })
  dateTo: string | null;

  @Column({ type: 'date', nullable: true })
  date: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  timeFrom: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  timeTo: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  comment: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
