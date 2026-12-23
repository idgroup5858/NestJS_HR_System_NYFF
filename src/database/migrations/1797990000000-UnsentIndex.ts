import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Markazga yuborilmagan o'tishlar indeksi — hisobga olinmaganlarisiz (`ignored`): ular yuborilmaydi, tugma rejimidagi
 * terminalda esa ko'p bo'ladi va har 10 soniyadagi qidiruvni sekinlashtirardi.
 */
export class UnsentIndex1797990000000 implements MigrationInterface {
  name = 'UnsentIndex1797990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_access_events_unsent"`);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_events_unsent" ON "access_events" ("occurredAt") WHERE "nyffSent" = false AND "ignored" = false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_access_events_unsent"`);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_events_unsent" ON "access_events" ("occurredAt") WHERE "nyffSent" = false`,
    );
  }
}
