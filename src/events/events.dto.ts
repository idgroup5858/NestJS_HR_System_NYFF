import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { DATE_PATTERN } from '../common/time';

export class EventQueryDto extends PageQueryDto {
  @IsOptional()
  @Matches(DATE_PATTERN)
  dateFrom?: string;

  @IsOptional()
  @Matches(DATE_PATTERN)
  dateTo?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  staffId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  deviceId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
