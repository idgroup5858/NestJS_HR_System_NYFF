import 'dotenv/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { text } from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Terminal hodisani XML ko'rinishida ham yuborishi mumkin
  app.use('/api/device-events', text({ type: ['application/xml', 'text/xml', 'text/plain'], limit: '5mb' }));
  app.setGlobalPrefix('api');
  app.enableCors();
  app.enableShutdownHooks();
  app.useGlobalPipes(
    // Noma'lum maydonlar jimgina tashlanadi (UI butun obyektni qaytarib yuborsa ham ishlaydi)
    new ValidationPipe({ transform: true, whitelist: true }),
  );

  const port = Number(process.env.PORT || 3001);
  // Terminallar va boshqa kompyuterlar ulanishi uchun barcha tarmoq kartalarida
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`HR tizimi: http://localhost:${port}`);
}
void bootstrap();
