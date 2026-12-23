import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { SubscriberKind } from '../common/enums';
import { Staff } from '../staff/staff.entity';

/** Havola orqali obuna bo'lgan chat. Bitta chat ham rahbar, ham xodim bo'lishi mumkin. */
@Entity('telegram_subscribers')
@Index(['chatId'])
export class TelegramSubscriber {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 32 })
  chatId: string;

  @Column({ type: 'varchar', length: 10 })
  kind: SubscriberKind;

  @Column({ type: 'int', nullable: true })
  staffId: number | null;

  @ManyToOne(() => Staff, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staffId' })
  staff: Staff | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  telegramName: string | null;

  /**
   * Qaysi botda obuna bo'lgan (token boshidagi raqam). Boshqa bot bu chatga birinchi bo'lib yoza olmaydi — bot almashsa
   * (o'z boti → umumiy bot) eski obuna hisobga olinmaydi, odam yangi botda qayta Start bosadi. `null` — noma'lum (eski yozuv).
   */
  @Column({ type: 'varchar', length: 20, nullable: true })
  botId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

/**
 * Chiquvchi xabarlar navbati. Bazada turadi — ilova qayta ishga tushsa ham yo'qolmaydi,
 * Telegram cheklovida (429) `nextAttemptAt` gacha kutiladi.
 */
@Entity('telegram_outbox')
@Index(['status', 'nextAttemptAt'])
export class TelegramOutbox {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 32 })
  chatId: string;

  @Column({ type: 'text' })
  text: string;

  /** Hodisa surati (JPEG) — faqat xabar yetkazilguncha; yuborilgach yoki bekor bo'lgach null qilinadi. */
  @Column({ type: 'bytea', nullable: true })
  photo: Buffer | null;

  @Column({ type: 'varchar', length: 10, default: 'pending' })
  status: 'pending' | 'sent' | 'failed';

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError: string | null;

  /** Qaysi bot bilan yuboriladi — bot almashsa navbatdagilar o'z boti bilan ketadi. `null` — hozirgi bot. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  botId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
