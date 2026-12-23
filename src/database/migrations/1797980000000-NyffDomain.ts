import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * NYFF serveri `fast.newyork24.uz` da (2026-12-23). Eski versiyada standart manzil `newyork24.uz` edi — filialda shu
 * saqlanib qolgan bo'lsa, yangisiga bir marta almashtiriladi (HR kaliti o'sha-o'sha). Boshqa manzilga tegilmaydi.
 */
export class NyffDomain1797980000000 implements MigrationInterface {
  name = 'NyffDomain1797980000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "settings" SET "value" = regexp_replace("value", '^https?://(www\\.)?newyork24\\.uz', 'https://fast.newyork24.uz') WHERE "key" = 'nyff.url' AND "value" ~ '^https?://(www\\.)?newyork24\\.uz(/|$)'`,
    );
  }

  public async down(): Promise<void> {
    // eski manzil ishlamaydi — qaytarilmaydi
  }
}
