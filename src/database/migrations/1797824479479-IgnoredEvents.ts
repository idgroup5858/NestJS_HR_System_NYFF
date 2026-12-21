import { Logger } from '@nestjs/common';
import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `access_events.ignored` — tugma rejimidagi terminalda tugma bosilmagan hodisa: tarixda qoladi, lekin davomat, oylik
 * va Telegramga ta'sir qilmaydi.
 *
 * Bazada allaqachon bor hodisalar ham belgilanadi: hozir tugma rejimida turgan terminaldagi (`checkEnabled`,
 * `breakEnabled` yoki `overtimeEnabled` yoqilgan) tugmasiz hodisalar. Ular davomatda Kirish–Chiqish juftini buzib
 * kelgan — belgilangach davomat va oylik qaytadan to'g'ri hisoblanadi.
 */
export class IgnoredEvents1797824479479 implements MigrationInterface {
  name = 'IgnoredEvents1797824479479';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "access_events" ADD "ignored" boolean NOT NULL DEFAULT false`);
    const [, affected] = (await queryRunner.query(
      `UPDATE "access_events" e SET "ignored" = true FROM "devices" d ` +
        `WHERE e."deviceId" = d."id" AND e."rawStatus" IS NULL AND (d."checkEnabled" OR d."breakEnabled" OR d."overtimeEnabled")`,
    )) as [unknown, number];
    if (affected) new Logger('Migration').log(`${affected} ta tugmasiz hodisa hisobdan chiqarildi (terminal tugma rejimida)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "access_events" DROP COLUMN "ignored"`);
  }
}
