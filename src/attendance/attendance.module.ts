import { Controller, Get, Module, Param, ParseIntPipe, Query } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { CentralModule } from '../central/central.module';
import { DATE_PATTERN, MONTH_PATTERN, currentMonth } from '../common/time';
import { EventsModule } from '../events/events.module';
import { Leave } from '../leaves/leave.entity';
import { Penalty } from '../penalties/penalty.entity';
import { Staff } from '../staff/staff.entity';
import { AttendanceService } from './attendance.service';

class RangeQuery {
  @Matches(DATE_PATTERN)
  dateFrom: string;

  @Matches(DATE_PATTERN)
  dateTo: string;
}

class StaffRangeQuery extends RangeQuery {
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  includeLeave?: boolean;
}

class TodayQuery {
  @IsOptional()
  @Matches(DATE_PATTERN)
  date?: string;
}

class MonthlyQuery {
  @IsOptional()
  @Matches(MONTH_PATTERN)
  month?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  limit?: number;
}

@Controller('attendance')
class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get('staff/:id')
  staff(@Param('id', ParseIntPipe) id: number, @Query() query: StaffRangeQuery) {
    return this.attendance.staffAttendance(id, query.dateFrom, query.dateTo, query.includeLeave ?? false);
  }

  @Get('today')
  today(@Query() query: TodayQuery) {
    return this.attendance.today(query.date);
  }

  @Get('summary')
  summary(@Query() query: RangeQuery) {
    return this.attendance.summary(query.dateFrom, query.dateTo);
  }

  @Get('monthly')
  monthly(@Query() query: MonthlyQuery) {
    return this.attendance.monthly(query.month ?? currentMonth(), query.search, query.page, query.limit);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Staff, Leave, Penalty]), EventsModule, CentralModule],
  controllers: [AttendanceController],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
