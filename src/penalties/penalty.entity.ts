import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { bigintNumber } from '../common/columns';
import type { PayType, PenaltyKind } from '../common/enums';

/** Jarima qoidasi: jami kechikish `thresholdMinutes` dan oshsa qo'llanadi (eng katta mosi). */
@Entity('penalties')
export class Penalty {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 10 })
  payType: PayType;

  @Column({ type: 'int' })
  thresholdMinutes: number;

  /** `fixed` — so'm, `percent` — foiz. */
  @Column('bigint', { transformer: bigintNumber })
  amount: number;

  @Column({ type: 'varchar', length: 10 })
  kind: PenaltyKind;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
