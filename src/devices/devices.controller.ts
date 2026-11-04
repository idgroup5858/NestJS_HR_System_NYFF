import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { CreateDeviceDto, DeviceConnectionDto, UpdateDeviceDto } from './device.dto';
import { DevicesService } from './devices.service';

@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  findAll() {
    return this.devices.findAll();
  }

  @Post('test')
  @HttpCode(200)
  test(@Body() dto: DeviceConnectionDto) {
    return this.devices.test(dto);
  }

  @Post()
  create(@Body() dto: CreateDeviceDto) {
    return this.devices.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDeviceDto) {
    return this.devices.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.devices.remove(id);
  }

  @Post(':id/apply')
  @HttpCode(200)
  apply(@Param('id', ParseIntPipe) id: number) {
    return this.devices.applyById(id);
  }

  @Post(':id/sync-staff')
  @HttpCode(200)
  syncStaff(@Param('id', ParseIntPipe) id: number) {
    return this.devices.syncStaff(id);
  }
}
