import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Kalit/qiymat sozlamalar: Telegram tokeni, kompaniya nomi, JWT kaliti va h.k. */
@Entity('settings')
export class Setting {
  @PrimaryColumn({ length: 64 })
  key: string;

  @Column({ type: 'text' })
  value: string;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
