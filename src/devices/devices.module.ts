import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StaffPhoto } from '../staff/staff-photo.entity';
import { Staff } from '../staff/staff.entity';
import { DeviceStaff } from './device-staff.entity';
import { DeviceSyncService } from './device-sync.service';
import { Device } from './device.entity';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { IsapiService } from './isapi.service';

@Module({
  imports: [TypeOrmModule.forFeature([Device, DeviceStaff, Staff, StaffPhoto])],
  controllers: [DevicesController],
  providers: [DevicesService, DeviceSyncService, IsapiService],
  exports: [DevicesService, DeviceSyncService, IsapiService],
})
export class DevicesModule {}
