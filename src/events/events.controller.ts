import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Logger,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { Public } from '../auth/public.decorator';
import { Device } from '../devices/device.entity';
import { DeviceMonitorService } from './device-monitor.service';
import { EventQueryDto } from './events.dto';
import { EventsService } from './events.service';
import { parsePush, pickPicture } from './push-parser';

@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  list(@Query() query: EventQueryDto) {
    return this.events.list(query);
  }
}

@Controller('devices')
export class DeviceEventsSyncController {
  constructor(private readonly monitor: DeviceMonitorService) {}

  @Post(':id/sync-events')
  @HttpCode(200)
  sync(@Param('id', ParseIntPipe) id: number) {
    return this.monitor.syncNow(id);
  }
}

/**
 * Terminal push'i. Token yo'q — faqat ro'yxatdagi qurilma IP'sidan qabul qilinadi.
 * Terminal tez javob kutadi: hodisa saqlanadi, rasm va Telegram fon rejimida.
 */
@Controller('device-events')
export class DevicePushController {
  private readonly logger = new Logger(DevicePushController.name);

  constructor(
    private readonly events: EventsService,
    @InjectRepository(Device) private readonly devices: Repository<Device>,
  ) {}

  @Public()
  @Post()
  @HttpCode(200)
  @UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: 5 * 1024 * 1024, files: 5 } }))
  async receive(@Req() request: Request, @Body() body: unknown, @UploadedFiles() files: Express.Multer.File[]) {
    const remote = (request.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    const incoming = parsePush(body);

    let device = await this.devices.findOneBy({ ip: remote });
    if (!device && incoming?.ipAddress) device = await this.devices.findOneBy({ ip: incoming.ipAddress });
    if (!device && incoming?.macAddress) device = await this.devices.findOneBy({ mac: incoming.macAddress });
    if (!device) throw new ForbiddenException('Noma’lum qurilma');

    // Yurak urishi va boshqa hodisalar — terminalga OK
    if (!incoming) return 'OK';

    const event = await this.events.ingest(device, incoming, 'push');
    if (event) {
      const deviceRef = device;
      void this.events.afterIngest(deviceRef, event, pickPicture(files)).catch((error) => this.logger.warn((error as Error).message));
    }
    return 'OK';
  }
}
