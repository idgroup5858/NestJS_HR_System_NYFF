import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR davomat va umumiy bot NYFF markazida (2026-12-22): xodimning doimiy belgisi (`staff.uid`), o'tish markazga
 * yuborilganmi (`access_events.nyffSent` — mavjud tarix ham yuboriladi) va obuna / navbatdagi xabar qaysi botniki
 * (`botId` — mavjudlari hozirgi botniki).
 */
export class HrCentral1797970000000 implements MigrationInterface {
  name = 'HrCentral1797970000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "staff" ADD "uid" uuid NOT NULL DEFAULT gen_random_uuid()`);
    await queryRunner.query(`ALTER TABLE "access_events" ADD "nyffSent" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "telegram_subscribers" ADD "botId" character varying(20)`);
    await queryRunner.query(`ALTER TABLE "telegram_outbox" ADD "botId" character varying(20)`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_b9c21a85a1a4f77ebb275b0b83" ON "staff" ("uid") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_events_unsent" ON "access_events" ("occurredAt") WHERE "nyffSent" = false`,
    );
    for (const table of ['telegram_subscribers', 'telegram_outbox']) {
      await queryRunner.query(
        `UPDATE "${table}" SET "botId" = split_part(s.value, ':', 1) FROM "settings" s WHERE s.key = 'telegram.token' AND s.value ~ '^[0-9]{1,20}:'`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_access_events_unsent"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b9c21a85a1a4f77ebb275b0b83"`);
    await queryRunner.query(`ALTER TABLE "telegram_outbox" DROP COLUMN "botId"`);
    await queryRunner.query(`ALTER TABLE "telegram_subscribers" DROP COLUMN "botId"`);
    await queryRunner.query(`ALTER TABLE "access_events" DROP COLUMN "nyffSent"`);
    await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN "uid"`);
  }
}
