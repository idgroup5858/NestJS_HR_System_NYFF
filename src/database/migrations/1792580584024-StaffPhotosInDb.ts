import { Logger } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rasmlar papkadan bazaga: xodimning asosiy rasmi — `staff_photos` (bytea), hodisa surati —
 * faqat Telegram navbatidagi xabarda (`telegram_outbox.photo`), yetkazilgach o'chiriladi.
 * Eski versiyadagi fayllar (`STORAGE_DIR`) bir marta bazaga ko'chiriladi; papkaning o'ziga tegilmaydi.
 */
export class StaffPhotosInDb1792580584024 implements MigrationInterface {
  name = 'StaffPhotosInDb1792580584024';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "staff_photos" ("staffId" integer NOT NULL, "data" bytea NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4029be521c179eb80948681ecea" PRIMARY KEY ("staffId"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_photos" ADD CONSTRAINT "FK_4029be521c179eb80948681ecea" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`ALTER TABLE "staff" ADD "hasPhoto" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "telegram_outbox" ADD "photo" bytea`);

    const logger = new Logger('Migration');
    const staff: { id: number; photoPath: string }[] = await queryRunner.query(
      `SELECT "id", "photoPath" FROM "staff" WHERE "photoPath" IS NOT NULL`,
    );
    let moved = 0;
    for (const row of staff) {
      const data = await readLegacyFile(row.photoPath);
      if (!data) continue;
      await queryRunner.query(`INSERT INTO "staff_photos" ("staffId", "data") VALUES ($1, $2)`, [row.id, data]);
      await queryRunner.query(`UPDATE "staff" SET "hasPhoto" = true WHERE "id" = $1`, [row.id]);
      moved++;
    }
    if (staff.length) logger.log(`Xodim rasmlari bazaga ko'chirildi: ${moved} / ${staff.length}`);

    // Hali yetkazilmagan xabarlar rasmi bilan ketsin
    const pending: { photoPath: string }[] = await queryRunner.query(
      `SELECT DISTINCT "photoPath" FROM "telegram_outbox" WHERE "status" = 'pending' AND "photoPath" IS NOT NULL`,
    );
    for (const row of pending) {
      const data = await readLegacyFile(row.photoPath);
      if (data) {
        await queryRunner.query(`UPDATE "telegram_outbox" SET "photo" = $1 WHERE "status" = 'pending' AND "photoPath" = $2`, [
          data,
          row.photoPath,
        ]);
      }
    }

    await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN "photoPath"`);
    await queryRunner.query(`ALTER TABLE "access_events" DROP COLUMN "photoPath"`);
    await queryRunner.query(`ALTER TABLE "telegram_outbox" DROP COLUMN "photoPath"`);
  }

  // Orqaga qaytarishda rasmlar faylga yozilmaydi — faqat sxema tiklanadi.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "telegram_outbox" ADD "photoPath" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "access_events" ADD "photoPath" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "staff" ADD "photoPath" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "telegram_outbox" DROP COLUMN "photo"`);
    await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN "hasPhoto"`);
    await queryRunner.query(`ALTER TABLE "staff_photos" DROP CONSTRAINT "FK_4029be521c179eb80948681ecea"`);
    await queryRunner.query(`DROP TABLE "staff_photos"`);
  }
}

/** Eski versiya rasmlarni `STORAGE_DIR` ostida nisbiy yo'l bilan saqlagan (`staff/12.jpg`). */
async function readLegacyFile(relative: string): Promise<Buffer | null> {
  const dir = process.env.STORAGE_DIR || './storage';
  const root = isAbsolute(dir) ? dir : resolve(process.cwd(), dir);
  try {
    return await readFile(join(root, relative));
  } catch {
    return null;
  }
}
