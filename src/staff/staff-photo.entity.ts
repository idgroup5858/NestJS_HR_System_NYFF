import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { Staff } from './staff.entity';

/**
 * Xodimning asosiy rasmi (terminalga yuboriladigan yuz) — bazada, alohida jadvalda:
 * baza ko'chirilsa yoki zaxiralansa rasm ham birga ketadi, xodimlar ro'yxati esa baytlarni yuklamaydi.
 */
@Entity('staff_photos')
export class StaffPhoto {
  @PrimaryColumn({ type: 'int' })
  staffId: number;

  @OneToOne(() => Staff, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staffId' })
  staff: Staff;

  /** JPEG, 480×640, ≤ 200 KB. */
  @Column({ type: 'bytea' })
  data: Buffer;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
