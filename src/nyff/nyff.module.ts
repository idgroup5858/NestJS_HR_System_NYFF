import { Body, Controller, Delete, Get, HttpCode, Module, Post, Put } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { NyffOutbox } from './nyff-outbox.entity';
import { NyffService } from './nyff.service';

class NyffConfigDto {
  @IsString()
  @MaxLength(200)
  url: string;

  @IsString()
  @MaxLength(200)
  key: string;

  /** markaz javob bermasa ham saqlash (internet yo'q paytda o'rnatilayotgan bo'lsa) */
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

/** Sozlamalar → "NYFF": markaz manzili va filialning HR kaliti (admin token bilan, global guard). */
@Controller('nyff')
class NyffController {
  constructor(private readonly nyff: NyffService) {}

  @Get()
  view() {
    return this.nyff.view();
  }

  @Put()
  configure(@Body() dto: NyffConfigDto) {
    return this.nyff.configure(dto);
  }

  @Post('test')
  @HttpCode(200)
  test() {
    return this.nyff.test();
  }

  @Delete()
  disconnect() {
    return this.nyff.disconnect();
  }
}

/** NYFF markazi bilan bog'lanish (ixtiyoriy) — Kirish / Chiqish hodisalarini yuborish navbati. */
@Module({
  imports: [TypeOrmModule.forFeature([NyffOutbox])],
  controllers: [NyffController],
  providers: [NyffService],
  exports: [NyffService],
})
export class NyffModule {}
