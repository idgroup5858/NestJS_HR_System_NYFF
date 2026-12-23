import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CentralModule } from '../central/central.module';
import { Device } from '../devices/device.entity';
import { DevicesModule } from '../devices/devices.module';
import { NyffModule } from '../nyff/nyff.module';
import { Staff } from '../staff/staff.entity';
import { TelegramModule } from '../telegram/telegram.module';
import { AccessEvent } from './access-event.entity';
import { DeviceMonitorService } from './device-monitor.service';
import { DeviceEventsSyncController, DevicePushController, EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({
  imports: [TypeOrmModule.forFeature([AccessEvent, Device, Staff]), DevicesModule, TelegramModule, NyffModule, CentralModule],
  controllers: [EventsController, DeviceEventsSyncController, DevicePushController],
  providers: [EventsService, DeviceMonitorService],
  exports: [EventsService],
})
export class EventsModule {}
