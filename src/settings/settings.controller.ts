import { Body, Controller, Get, Patch } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { SETTING, SettingsService } from './settings.service';

class UpdateSettingsDto {
  @IsString()
  @MaxLength(100)
  companyName: string;
}

@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  view() {
    return this.settings.view();
  }

  @Patch()
  async update(@Body() dto: UpdateSettingsDto) {
    await this.settings.set(SETTING.companyName, dto.companyName.trim());
    return this.settings.view();
  }
}
