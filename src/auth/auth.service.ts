import { HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { Repository } from 'typeorm';
import { appError } from '../common/errors';
import { SETTING, SettingsService } from '../settings/settings.service';
import { Admin } from './admin.entity';

export interface TokenPayload {
  sub: number;
  login: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private secret = '';

  constructor(
    @InjectRepository(Admin) private readonly admins: Repository<Admin>,
    private readonly jwt: JwtService,
    private readonly settings: SettingsService,
  ) {}

  /** `.env` da JWT_SECRET bo'lmasa — bazada bir marta yaratilib saqlanadi. */
  async onModuleInit() {
    const fromEnv = process.env.JWT_SECRET?.trim();
    if (fromEnv) {
      this.secret = fromEnv;
      return;
    }
    let stored = await this.settings.get(SETTING.jwtSecret);
    if (!stored) {
      stored = randomBytes(32).toString('hex');
      await this.settings.set(SETTING.jwtSecret, stored);
    }
    this.secret = stored;
  }

  async status() {
    return { setupRequired: (await this.admins.count()) === 0 };
  }

  async setup(login: string, password: string) {
    if ((await this.admins.count()) > 0) {
      throw appError(HttpStatus.CONFLICT, 'SETUP_DONE', 'Administrator allaqachon yaratilgan');
    }
    const admin = await this.admins.save(
      this.admins.create({ login: login.trim(), passwordHash: await bcrypt.hash(password, 10) }),
    );
    return this.session(admin);
  }

  async login(login: string, password: string) {
    if ((await this.admins.count()) === 0) {
      throw appError(HttpStatus.FORBIDDEN, 'SETUP_REQUIRED', 'Avval administrator yaratilishi kerak');
    }
    const admin = await this.admins.findOneBy({ login: login.trim() });
    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      throw appError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', "Login yoki parol noto'g'ri");
    }
    return this.session(admin);
  }

  async changePassword(adminId: number, currentPassword: string, newPassword: string) {
    const admin = await this.admins.findOneByOrFail({ id: adminId });
    if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
      throw appError(HttpStatus.BAD_REQUEST, 'WRONG_PASSWORD', "Joriy parol noto'g'ri");
    }
    admin.passwordHash = await bcrypt.hash(newPassword, 10);
    await this.admins.save(admin);
  }

  async verify(token: string): Promise<TokenPayload | null> {
    try {
      const payload = await this.jwt.verifyAsync<TokenPayload>(token, { secret: this.secret });
      // Admin o'chirilgan bo'lsa eski token ishlamasin
      return (await this.admins.existsBy({ id: payload.sub })) ? payload : null;
    } catch {
      return null;
    }
  }

  private async session(admin: Admin) {
    const payload: TokenPayload = { sub: admin.id, login: admin.login };
    const token = await this.jwt.signAsync(payload, { secret: this.secret, expiresIn: '7d' });
    return { token, admin: { id: admin.id, login: admin.login } };
  }
}
