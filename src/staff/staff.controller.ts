import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CreateStaffDto, DismissDto, ImportFromDeviceDto, StaffQueryDto, UpdateStaffDto } from './staff.dto';
import { StaffImportService } from './staff-import.service';
import { StaffService } from './staff.service';

@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  findAll(@Query() query: StaffQueryDto) {
    return this.staff.findAll(query);
  }

  @Get('next-employee-no')
  nextEmployeeNo() {
    return this.staff.nextEmployeeNo();
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.staff.detail(id);
  }

  @Post()
  create(@Body() dto: CreateStaffDto) {
    return this.staff.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateStaffDto) {
    return this.staff.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.staff.remove(id);
  }

  @Post(':id/photo')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 10 * 1024 * 1024 } }))
  setPhoto(@Param('id', ParseIntPipe) id: number, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.staff.setPhoto(id, file);
  }

  @Get(':id/photo')
  async photo(@Param('id', ParseIntPipe) id: number) {
    return new StreamableFile(await this.staff.photo(id), { type: 'image/jpeg' });
  }

  @Post(':id/sync')
  @HttpCode(200)
  sync(@Param('id', ParseIntPipe) id: number) {
    return this.staff.syncNow(id);
  }

  @Post(':id/dismiss')
  @HttpCode(200)
  dismiss(@Param('id', ParseIntPipe) id: number, @Body() dto: DismissDto) {
    return this.staff.dismiss(id, dto.date);
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(@Param('id', ParseIntPipe) id: number) {
    return this.staff.restore(id);
  }

  @Get(':id/telegram-link')
  telegramLink(@Param('id', ParseIntPipe) id: number) {
    return this.staff.telegramLink(id);
  }

  @Post(':id/telegram-link/regenerate')
  @HttpCode(200)
  regenerateTelegramLink(@Param('id', ParseIntPipe) id: number) {
    return this.staff.regenerateTelegramLink(id);
  }
}

/** Terminaldan import — yo'l `/devices/:id/...`, lekin xodim yaratadi. */
@Controller('devices')
export class StaffImportController {
  constructor(private readonly importer: StaffImportService) {}

  @Get(':id/users')
  users(@Param('id', ParseIntPipe) id: number) {
    return this.importer.deviceUsers(id);
  }

  @Post(':id/import')
  @HttpCode(200)
  import(@Param('id', ParseIntPipe) id: number, @Body() dto: ImportFromDeviceDto) {
    return this.importer.importUsers(id, dto.employeeNos);
  }
}
