import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  ArrayUnique,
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
import { PAY_TYPES, SHIFTS, type PayType, type Shift } from '../common/enums';
import { HHMM_PATTERN } from '../common/time';

const TIME_MESSAGE = "Vaqt 'HH:MM' ko'rinishida bo'lishi kerak";

export class CreatePlanDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsIn(SHIFTS)
  shift: Shift;

  @IsIn(PAY_TYPES)
  payType: PayType;

  @Matches(HHMM_PATTERN, { message: TIME_MESSAGE })
  checkIn: string;

  @Matches(HHMM_PATTERN, { message: TIME_MESSAGE })
  checkOut: string;

  @IsOptional()
  @Matches(HHMM_PATTERN, { message: TIME_MESSAGE })
  breakStart?: string | null;

  @IsOptional()
  @Matches(HHMM_PATTERN, { message: TIME_MESSAGE })
  breakEnd?: string | null;

  @IsOptional()
  @Matches(HHMM_PATTERN, { message: TIME_MESSAGE })
  overtimeIn?: string | null;

  @IsOptional()
  @Matches(HHMM_PATTERN, { message: TIME_MESSAGE })
  overtimeOut?: string | null;

  @IsOptional()
  @IsBoolean()
  checkPenalty?: boolean;

  @IsOptional()
  @IsBoolean()
  breakPenalty?: boolean;

  @IsOptional()
  @IsBoolean()
  overtimePenalty?: boolean;

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  workDays: number[];
}

export class UpdatePlanDto extends PartialType(CreatePlanDto) {}
