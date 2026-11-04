import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('devices')
export class Device {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  name: string;

  @Column({ unique: true, length: 64 })
  ip: string;

  @Column({ type: 'int', default: 80 })
  port: number;

  @Column({ default: false })
  useHttps: boolean;

  @Column({ length: 64 })
  username: string;

  /** Terminalga kirish uchun ochiq holda kerak; API javobida qaytarilmaydi. */
  @Column({ length: 128 })
  password: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  model: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  serialNo: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  mac: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  firmware: string | null;

  /** Terminal tugmalari: Kirish/Chiqish, Tushlik, Qo'shimcha ish. */
  @Column({ default: true })
  checkEnabled: boolean;

  @Column({ default: false })
  breakEnabled: boolean;

  @Column({ default: false })
  overtimeEnabled: boolean;

  @Column({ default: false })
  online: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  /** Hodisalar shu vaqtgacha terminaldan tortib olingan. */
  @Column({ type: 'timestamptz', nullable: true })
  lastSyncAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastTimeSetAt: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
