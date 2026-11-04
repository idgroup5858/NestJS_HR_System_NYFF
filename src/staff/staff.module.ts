import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DevicesModule } from '../devices/devices.module';
import { Plan } from '../plans/plan.entity';
import { TelegramSubscriber } from '../telegram/telegram.entities';
import { StaffController, StaffImportController } from './staff.controller';
import { StaffPhoto } from './staff-photo.entity';
import { Staff } from './staff.entity';
import { StaffImportService } from './staff-import.service';
import { StaffService } from './staff.service';

@Module({
  imports: [TypeOrmModule.forFeature([Staff, StaffPhoto, Plan, TelegramSubscriber]), DevicesModule],
  controllers: [StaffController, StaffImportController],
  providers: [StaffService, StaffImportService],
  exports: [StaffService],
})
export class StaffModule {}
