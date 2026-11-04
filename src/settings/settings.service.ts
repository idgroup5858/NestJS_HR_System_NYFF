import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { lanAddresses } from '../common/network';
import { Setting } from './setting.entity';

export const SETTING = {
  companyName: 'company.name',
  jwtSecret: 'auth.jwtSecret',
  telegramToken: 'telegram.token',
  telegramUsername: 'telegram.username',
  telegramManagerToken: 'telegram.managerToken',
  telegramOffset: 'telegram.offset',
  telegramLanguage: 'telegram.language',
  telegramEventMode: 'telegram.eventMode',
  // NYFF markazi: manzil, filialning HR kaliti, kalit tekshirilganda markaz aytgan filial nomi, oxirgi yuborilgan
  // vaqt, markaz oxirgi marta javob bergan vaqt (ping yoki yuborish)
  nyffUrl: 'nyff.url',
  nyffKey: 'nyff.key',
  nyffBranchName: 'nyff.branchName',
  nyffLastSentAt: 'nyff.lastSentAt',
  nyffLastSeenAt: 'nyff.lastSeenAt',
} as const;

@Injectable()
export class SettingsService {
  constructor(@InjectRepository(Setting) private readonly settings: Repository<Setting>) {}

  async get(key: string): Promise<string | null> {
    const row = await this.settings.findOneBy({ key });
    return row?.value ?? null;
  }

  async getMany(keys: string[]): Promise<Record<string, string | null>> {
    const rows = await this.settings.findBy({ key: In(keys) });
    const values: Record<string, string | null> = Object.fromEntries(keys.map((key) => [key, null]));
    for (const row of rows) values[row.key] = row.value;
    return values;
  }

  async set(key: string, value: string | null): Promise<void> {
    if (value === null) {
      await this.settings.delete({ key });
      return;
    }
    await this.settings.upsert({ key, value }, ['key']);
  }

  async view() {
    return {
      companyName: (await this.get(SETTING.companyName)) ?? '',
      serverUrls: this.serverUrls(),
    };
  }

  /** Boshqa kompyuterlardan ochish uchun LAN manzillar. */
  serverUrls(): string[] {
    const port = process.env.PORT || '3001';
    return lanAddresses().map((ip) => `http://${ip}:${port}`);
  }
}
