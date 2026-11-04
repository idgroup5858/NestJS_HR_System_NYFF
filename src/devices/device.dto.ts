import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsInt, IsIP, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class DeviceConnectionDto {
  @IsIP('4')
  ip: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number;

  @IsOptional()
  @IsBoolean()
  useHttps?: boolean;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  username: string;

  @IsString()
  @MaxLength(128)
  password: string;
}

export class CreateDeviceDto extends DeviceConnectionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsBoolean()
  checkEnabled: boolean;

  @IsBoolean()
  breakEnabled: boolean;

  @IsBoolean()
  overtimeEnabled: boolean;
}

export class UpdateDeviceDto extends PartialType(CreateDeviceDto) {}
