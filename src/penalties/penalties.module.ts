import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { Repository } from 'typeorm';
import { CentralModule, LocalPayGuard } from '../central/central.module';
import { PAY_TYPES, PENALTY_KINDS, type PayType, type PenaltyKind } from '../common/enums';
import { notFound } from '../common/errors';
import { Penalty } from './penalty.entity';

class CreatePenaltyDto {
  @IsIn(PAY_TYPES)
  payType: PayType;

  @IsInt()
  @Min(0)
  @Max(1440)
  thresholdMinutes: number;

  /** `percent` uchun 0–100 — servisda tekshiriladi (tur PATCH da alohida kelishi mumkin). */
  @IsInt()
  @Min(0)
  amount: number;

  @IsIn(PENALTY_KINDS)
  kind: PenaltyKind;
}

class UpdatePenaltyDto extends PartialType(CreatePenaltyDto) {}

@Injectable()
export class PenaltiesService {
  constructor(@InjectRepository(Penalty) private readonly penalties: Repository<Penalty>) {}

  findAll() {
    return this.penalties.find({ order: { payType: 'ASC', thresholdMinutes: 'ASC' } });
  }

  create(dto: CreatePenaltyDto) {
    return this.penalties.save(this.checked(this.penalties.create(dto)));
  }

  async update(id: number, dto: UpdatePenaltyDto) {
    const penalty = await this.penalties.findOneBy({ id });
    if (!penalty) throw notFound('Jarima topilmadi');
    return this.penalties.save(this.checked(Object.assign(penalty, dto)));
  }

  private checked(penalty: Penalty) {
    if (penalty.kind === 'percent' && penalty.amount > 100) {
      throw new BadRequestException(["Foiz 100 dan oshmasligi kerak"]);
    }
    return penalty;
  }

  async remove(id: number) {
    const penalty = await this.penalties.findOneBy({ id });
    if (!penalty) throw notFound('Jarima topilmadi');
    await this.penalties.remove(penalty);
  }
}

@UseGuards(LocalPayGuard)
@Controller('penalties')
class PenaltiesController {
  constructor(private readonly penalties: PenaltiesService) {}

  @Get()
  findAll() {
    return this.penalties.findAll();
  }

  @Post()
  create(@Body() dto: CreatePenaltyDto) {
    return this.penalties.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePenaltyDto) {
    return this.penalties.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.penalties.remove(id);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Penalty]), CentralModule],
  controllers: [PenaltiesController],
  providers: [PenaltiesService],
  exports: [PenaltiesService],
})
export class PenaltiesModule {}
