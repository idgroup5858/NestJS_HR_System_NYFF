import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { DeviceSyncStatus } from '../common/enums';
import { Staff } from '../staff/staff.entity';
import { Device } from './device.entity';

/**
 * Xodim ↔ qurilma sinxron holati. Qurilma o'chiq bo'lsa yozuv `pending` bo'lib qoladi va
 * qurilma onlayn bo'lganda qayta yuboriladi. `delete` — terminaldan o'chirish kutilmoqda
 * (xodim o'chirilgan bo'lsa ham tabel raqami saqlanadi, shuning uchun `staffId` ixtiyoriy).
 */
@Entity('device_staff')
@Index(['deviceId', 'employeeNo'], { unique: true })
export class DeviceStaff {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  deviceId: number;

  @ManyToOne(() => Device, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'deviceId' })
  device: Device;

  @Column({ type: 'int' })
  employeeNo: number;

  @Column({ type: 'int', nullable: true })
  staffId: number | null;

  @ManyToOne(() => Staff, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'staffId' })
  staff: Staff | null;

  @Column({ type: 'varchar', length: 10 })
  action: 'upsert' | 'delete';

  @Column({ type: 'varchar', length: 10 })
  status: DeviceSyncStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  error: string | null;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
