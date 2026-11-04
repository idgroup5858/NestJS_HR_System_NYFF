import { MigrationInterface, QueryRunner } from "typeorm";

export class Init1792568209255 implements MigrationInterface {
    name = 'Init1792568209255'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "admins" ("id" SERIAL NOT NULL, "login" character varying(64) NOT NULL, "passwordHash" character varying(100) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_3d704d9a959cb04ba6f7e942ddb" UNIQUE ("login"), CONSTRAINT "PK_e3b38270c97a854c48d2e80874e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "devices" ("id" SERIAL NOT NULL, "name" character varying(100) NOT NULL, "ip" character varying(64) NOT NULL, "port" integer NOT NULL DEFAULT '80', "useHttps" boolean NOT NULL DEFAULT false, "username" character varying(64) NOT NULL, "password" character varying(128) NOT NULL, "model" character varying(64), "serialNo" character varying(64), "mac" character varying(32), "firmware" character varying(64), "checkEnabled" boolean NOT NULL DEFAULT true, "breakEnabled" boolean NOT NULL DEFAULT false, "overtimeEnabled" boolean NOT NULL DEFAULT false, "online" boolean NOT NULL DEFAULT false, "lastSeenAt" TIMESTAMP WITH TIME ZONE, "lastSyncAt" TIMESTAMP WITH TIME ZONE, "lastTimeSetAt" TIMESTAMP WITH TIME ZONE, "lastError" character varying(500), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_8a8223ff11ccbc967ca8a827c01" UNIQUE ("ip"), CONSTRAINT "PK_b1514758245c12daf43486dd1f0" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "plans" ("id" SERIAL NOT NULL, "name" character varying(100) NOT NULL, "shift" character varying(10) NOT NULL, "payType" character varying(10) NOT NULL, "checkIn" character varying(5), "checkOut" character varying(5), "breakStart" character varying(5), "breakEnd" character varying(5), "overtimeIn" character varying(5), "overtimeOut" character varying(5), "checkPenalty" boolean NOT NULL DEFAULT false, "breakPenalty" boolean NOT NULL DEFAULT false, "overtimePenalty" boolean NOT NULL DEFAULT false, "workDays" integer array NOT NULL DEFAULT '{1,2,3,4,5}', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3720521a81c7c24fe9b7202ba61" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "staff" ("id" SERIAL NOT NULL, "employeeNo" integer NOT NULL, "firstName" character varying(100) NOT NULL, "lastName" character varying(100) NOT NULL, "middleName" character varying(100), "birthDate" date, "gender" character varying(10), "phone" character varying(30), "address" character varying(255), "salary" bigint NOT NULL DEFAULT '0', "overtimeRate" bigint NOT NULL DEFAULT '0', "overtimeType" character varying(10) NOT NULL DEFAULT 'hourly', "planId" integer, "penaltyEnabled" boolean NOT NULL DEFAULT false, "telegramNotify" boolean NOT NULL DEFAULT true, "telegramToken" character varying(32) NOT NULL, "photoPath" character varying(255), "photoVersion" integer NOT NULL DEFAULT '0', "status" character varying(10) NOT NULL DEFAULT 'active', "dismissedAt" date, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_e4ee98bb552756c180aec1e854a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_2f1b43f7b72a747b0d381caa1d" ON "staff" ("employeeNo") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_f2dedaa691bc0a5d0386a4de34" ON "staff" ("telegramToken") `);
        await queryRunner.query(`CREATE TABLE "device_staff" ("id" SERIAL NOT NULL, "deviceId" integer NOT NULL, "employeeNo" integer NOT NULL, "staffId" integer, "action" character varying(10) NOT NULL, "status" character varying(10) NOT NULL, "error" character varying(500), "attempts" integer NOT NULL DEFAULT '0', "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ce8487c02613aa55ded2456b4ac" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_36f3265c812dc8dc474a36d3a1" ON "device_staff" ("deviceId", "employeeNo") `);
        await queryRunner.query(`CREATE TABLE "access_events" ("id" SERIAL NOT NULL, "deviceId" integer, "deviceName" character varying(100), "serialNo" bigint NOT NULL, "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL, "date" date NOT NULL, "time" character varying(8) NOT NULL, "employeeNo" character varying(32) NOT NULL, "staffId" integer, "rawStatus" character varying(16), "status" character varying(16) NOT NULL, "label" character varying(64), "name" character varying(100), "source" character varying(8) NOT NULL, "photoPath" character varying(255), "pictureUrl" character varying(500), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b5edb54463ff60f59a3d40f71e3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_e3d8c4ffdc3b2449b276e555c1" ON "access_events" ("date") `);
        await queryRunner.query(`CREATE INDEX "IDX_15b8a6c50e1ebddc3dbe71e270" ON "access_events" ("staffId", "occurredAt") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_bde70007089fa1a20e7f868eb5" ON "access_events" ("deviceId", "employeeNo", "occurredAt") `);
        await queryRunner.query(`CREATE TABLE "leaves" ("id" SERIAL NOT NULL, "staffId" integer NOT NULL, "type" character varying(10) NOT NULL, "dateFrom" date, "dateTo" date, "date" date, "timeFrom" character varying(5), "timeTo" character varying(5), "comment" character varying(500), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4153ec7270da3d07efd2e11e2a7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_8c326440246cc679dfc6c02f4e" ON "leaves" ("staffId") `);
        await queryRunner.query(`CREATE TABLE "payments" ("id" SERIAL NOT NULL, "staffId" integer NOT NULL, "type" character varying(10) NOT NULL, "amount" bigint NOT NULL, "method" character varying(10) NOT NULL, "comment" character varying(500), "date" date NOT NULL, "time" character varying(8) NOT NULL, "salarySnapshot" bigint NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_8a189c4ddc6b7991bae124dbb3" ON "payments" ("staffId", "date") `);
        await queryRunner.query(`CREATE TABLE "penalties" ("id" SERIAL NOT NULL, "payType" character varying(10) NOT NULL, "thresholdMinutes" integer NOT NULL, "amount" bigint NOT NULL, "kind" character varying(10) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c917b09222ad10103d984fc4e7e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "settings" ("key" character varying(64) NOT NULL, "value" text NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c8639b7626fa94ba8265628f214" PRIMARY KEY ("key"))`);
        await queryRunner.query(`CREATE TABLE "telegram_subscribers" ("id" SERIAL NOT NULL, "chatId" character varying(32) NOT NULL, "kind" character varying(10) NOT NULL, "staffId" integer, "telegramName" character varying(255), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c87fc352d385cc2c604f6bd24fd" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4d5cb129f7c268a9719399f259" ON "telegram_subscribers" ("chatId") `);
        await queryRunner.query(`CREATE TABLE "telegram_outbox" ("id" SERIAL NOT NULL, "chatId" character varying(32) NOT NULL, "text" text NOT NULL, "photoPath" character varying(255), "status" character varying(10) NOT NULL DEFAULT 'pending', "attempts" integer NOT NULL DEFAULT '0', "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastError" character varying(500), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0e8d095f02b53e88451b41120f7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_885b533be30db67032beb05019" ON "telegram_outbox" ("status", "nextAttemptAt") `);
        await queryRunner.query(`ALTER TABLE "staff" ADD CONSTRAINT "FK_5b80873487aef1cc259a74556cb" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "device_staff" ADD CONSTRAINT "FK_aa9911fce6dd9086d771e71f139" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "device_staff" ADD CONSTRAINT "FK_054b6d05f3363671f105045594a" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "access_events" ADD CONSTRAINT "FK_376c12772550b7b45cd1c7cb774" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "access_events" ADD CONSTRAINT "FK_71e0f74485f42d53da5bd4efa9c" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "leaves" ADD CONSTRAINT "FK_8c326440246cc679dfc6c02f4e6" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_d86c71ce4a0e7998f9665828265" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "telegram_subscribers" ADD CONSTRAINT "FK_f224ddd1f02f1db88ebdbf19f58" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "telegram_subscribers" DROP CONSTRAINT "FK_f224ddd1f02f1db88ebdbf19f58"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_d86c71ce4a0e7998f9665828265"`);
        await queryRunner.query(`ALTER TABLE "leaves" DROP CONSTRAINT "FK_8c326440246cc679dfc6c02f4e6"`);
        await queryRunner.query(`ALTER TABLE "access_events" DROP CONSTRAINT "FK_71e0f74485f42d53da5bd4efa9c"`);
        await queryRunner.query(`ALTER TABLE "access_events" DROP CONSTRAINT "FK_376c12772550b7b45cd1c7cb774"`);
        await queryRunner.query(`ALTER TABLE "device_staff" DROP CONSTRAINT "FK_054b6d05f3363671f105045594a"`);
        await queryRunner.query(`ALTER TABLE "device_staff" DROP CONSTRAINT "FK_aa9911fce6dd9086d771e71f139"`);
        await queryRunner.query(`ALTER TABLE "staff" DROP CONSTRAINT "FK_5b80873487aef1cc259a74556cb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_885b533be30db67032beb05019"`);
        await queryRunner.query(`DROP TABLE "telegram_outbox"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4d5cb129f7c268a9719399f259"`);
        await queryRunner.query(`DROP TABLE "telegram_subscribers"`);
        await queryRunner.query(`DROP TABLE "settings"`);
        await queryRunner.query(`DROP TABLE "penalties"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8a189c4ddc6b7991bae124dbb3"`);
        await queryRunner.query(`DROP TABLE "payments"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8c326440246cc679dfc6c02f4e"`);
        await queryRunner.query(`DROP TABLE "leaves"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bde70007089fa1a20e7f868eb5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_15b8a6c50e1ebddc3dbe71e270"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e3d8c4ffdc3b2449b276e555c1"`);
        await queryRunner.query(`DROP TABLE "access_events"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_36f3265c812dc8dc474a36d3a1"`);
        await queryRunner.query(`DROP TABLE "device_staff"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f2dedaa691bc0a5d0386a4de34"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2f1b43f7b72a747b0d381caa1d"`);
        await queryRunner.query(`DROP TABLE "staff"`);
        await queryRunner.query(`DROP TABLE "plans"`);
        await queryRunner.query(`DROP TABLE "devices"`);
        await queryRunner.query(`DROP TABLE "admins"`);
    }

}
