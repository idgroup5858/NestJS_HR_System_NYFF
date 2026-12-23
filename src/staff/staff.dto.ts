import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { GENDERS, OVERTIME_TYPES, STAFF_STATUSES, type Gender, type OvertimeType, type StaffStatus } from '../common/enums';
import { PageQueryDto } from '../common/pagination';
import { DATE_PATTERN } from '../common/time';

export class CreateStaffDto {
  @IsInt()
  @Min(1)
  @Max(99_999_999)
  employeeNo: number;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  middleName?: string | null;

  @IsOptional()
  @Matches(DATE_PATTERN)
  birthDate?: string | null;

  @IsOptional()
  @IsIn(GENDERS)
  gender?: Gender | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string | null;

  /** oylik ma'lumotlari NYFF markazida bo'lsa — kerak emas (yuborilsa ham e'tiborga olinmaydi) */
  @IsOptional()
  @IsInt()
  @Min(0)
  salary?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  overtimeRate?: number;

  @IsOptional()
  @IsIn(OVERTIME_TYPES)
  overtimeType?: OvertimeType;

  @IsOptional()
  @IsInt()
  planId?: number | null;

  @IsOptional()
  @IsBoolean()
  penaltyEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  telegramNotify?: boolean;
}

export class UpdateStaffDto extends PartialType(CreateStaffDto) {}

export class StaffQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(STAFF_STATUSES)
  status?: StaffStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  planId?: number;
}

export class DismissDto {
  @Matches(DATE_PATTERN)
  date: string;
}

export class ImportFromDeviceDto {
  @IsArray()
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  employeeNos: string[];
}
