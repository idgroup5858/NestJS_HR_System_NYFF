import { MigrationInterface, QueryRunner } from 'typeorm';

/** NYFF markaziga yuboriladigan Kirish / Chiqish hodisalari navbati (`nyff_outbox`). */
export class NyffOutbox1793760000000 implements MigrationInterface {
  name = 'NyffOutbox1793760000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "nyff_outbox" ("id" SERIAL NOT NULL, "employeeNo" character varying(32) NOT NULL, "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying(16) NOT NULL, "device" character varying(100) NOT NULL DEFAULT '', "attempts" integer NOT NULL DEFAULT '0', "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastError" character varying(500), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_nyff_outbox" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_nyff_outbox_nextAttemptAt" ON "nyff_outbox" ("nextAttemptAt") `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_nyff_outbox_nextAttemptAt"`);
    await queryRunner.query(`DROP TABLE "nyff_outbox"`);
  }
}
