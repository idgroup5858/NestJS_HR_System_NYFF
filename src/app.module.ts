import { Controller, DynamicModule, Get, Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { AttendanceModule } from './attendance/attendance.module';
import { AuthModule } from './auth/auth.module';
import { Public } from './auth/public.decorator';
import { CentralModule } from './central/central.module';
import { DatabaseModule } from './database/database.module';
import { DevicesModule } from './devices/devices.module';
import { EventsModule } from './events/events.module';
import { LeavesModule } from './leaves/leaves.module';
import { NyffModule } from './nyff/nyff.module';
import { PaymentsModule } from './payments/payments.module';
import { PenaltiesModule } from './penalties/penalties.module';
import { PlansModule } from './plans/plans.module';
import { SettingsModule } from './settings/settings.module';
import { StaffModule } from './staff/staff.module';
import { TelegramModule } from './telegram/telegram.module';

@Controller('health')
class HealthController {
  @Public()
  @Get()
  health() {
    return { ok: true };
  }
}

/** Tayyor UI (`UI_DIST`) bo'lsa — `/` da beriladi, `/api` dan tashqari hamma yo'l index.html ga (SPA). */
function uiModule(): DynamicModule[] {
  const dir = process.env.UI_DIST || '../ReactJS_HR_System_NYFF/dist';
  const rootPath = isAbsolute(dir) ? dir : resolve(process.cwd(), dir);
  if (!existsSync(join(rootPath, 'index.html'))) {
    new Logger('UI').warn(`UI topilmadi (${rootPath}) — faqat API ishlaydi`);
    return [];
  }
  return [ServeStaticModule.forRoot({ rootPath, exclude: ['/api/{*path}'] })];
}

@Module({
  imports: [
    // .env birinchi yuklanadi — quyidagi modullar process.env dan o'qiydi
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    SettingsModule,
    AuthModule,
    PlansModule,
    PenaltiesModule,
    DevicesModule,
    StaffModule,
    TelegramModule,
    EventsModule,
    AttendanceModule,
    LeavesModule,
    PaymentsModule,
    // NYFF markazi bilan bog'lanish (ixtiyoriy — Sozlamalar → "NYFF")
    NyffModule,
    // Davomat va oylik NYFF admin panelida (NYFF ulangan bo'lsa)
    CentralModule,
    ...uiModule(),
  ],
  controllers: [HealthController],
})
export class AppModule {}
