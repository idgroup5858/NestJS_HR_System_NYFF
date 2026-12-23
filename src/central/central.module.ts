import { CanActivate, Controller, ExecutionContext, Get, Injectable, Module } from '@nestjs/common';
import type { Request } from 'express';
import { NyffModule } from '../nyff/nyff.module';
import { TelegramModule } from '../telegram/telegram.module';
import { TelegramService } from '../telegram/telegram.service';
import { CentralService } from './central.service';

/** Ish rejasi, jarima, ruxsat va to'lovlar: NYFF markaziga o'tgan bo'lsa bu yerda o'zgartirilmaydi (`HR_CENTRAL`). */
@Injectable()
export class LocalPayGuard implements CanActivate {
  constructor(private readonly central: CentralService) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.switchToHttp().getRequest<Request>().method !== 'GET') this.central.assertLocal();
    return true;
  }
}

/** Ekran uchun: nima NYFF admin panelidan boshqariladi. */
@Controller('central')
class CentralController {
  constructor(
    private readonly central: CentralService,
    private readonly telegram: TelegramService,
  ) {}

  @Get()
  async view() {
    return { ...(await this.central.view()), bot: this.telegram.centralView };
  }
}

@Module({
  imports: [NyffModule, TelegramModule],
  controllers: [CentralController],
  providers: [CentralService, LocalPayGuard],
  exports: [CentralService, LocalPayGuard],
})
export class CentralModule {}
