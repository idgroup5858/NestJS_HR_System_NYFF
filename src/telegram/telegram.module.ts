import { Body, Controller, Delete, Get, HttpCode, Module, Param, ParseIntPipe, Patch, Post, Put } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { AccessEvent } from '../events/access-event.entity';
import { NyffModule } from '../nyff/nyff.module';
import { Payment } from '../payments/payment.entity';
import { Staff } from '../staff/staff.entity';
import { CentralBotService } from './central-bot.service';
import { EVENT_MODES, type EventMode } from './event-mode';
import { TelegramOutbox, TelegramSubscriber } from './telegram.entities';
import { TelegramNotifier } from './telegram.notifier';
import { TelegramService } from './telegram.service';
import type { BotLanguage } from './telegram.texts';

class TokenDto {
  @IsString()
  @Matches(/^\d+:[A-Za-z0-9_-]{30,}$/, { message: "Bot tokeni noto'g'ri ko'rinishda" })
  token: string;
}

class TelegramSettingsDto {
  @IsOptional()
  @IsIn(['uz', 'ru'])
  language?: BotLanguage;

  @IsOptional()
  @IsIn(EVENT_MODES)
  eventMode?: EventMode;
}

@Controller('telegram')
class TelegramController {
  constructor(private readonly telegram: TelegramService) {}

  @Get()
  state() {
    return this.telegram.state();
  }

  @Put('token')
  setToken(@Body() dto: TokenDto) {
    return this.telegram.setToken(dto.token.trim());
  }

  @Delete('token')
  clearToken() {
    return this.telegram.clearToken();
  }

  @Patch('settings')
  settings(@Body() dto: TelegramSettingsDto) {
    return this.telegram.updateSettings(dto);
  }

  @Post('manager-link/regenerate')
  @HttpCode(200)
  regenerate() {
    return this.telegram.regenerateManagerToken();
  }

  @Delete('subscribers/:id')
  @HttpCode(204)
  removeSubscriber(@Param('id', ParseIntPipe) id: number) {
    return this.telegram.removeSubscriber(id);
  }

  @Post('test')
  @HttpCode(200)
  test() {
    return this.telegram.sendTest();
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([TelegramSubscriber, TelegramOutbox, Staff, Payment, AccessEvent]), NyffModule],
  controllers: [TelegramController],
  providers: [TelegramService, TelegramNotifier, CentralBotService],
  exports: [TelegramService, TelegramNotifier],
})
export class TelegramModule {}
