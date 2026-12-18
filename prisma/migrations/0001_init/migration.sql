-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'DOCTOR', 'NURSE', 'DESK');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "ChildStatus" AS ENUM ('ACTIVE', 'MOVED', 'DECEASED', 'OPTED_OUT');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('MILD', 'MODERATE', 'SEVERE');

-- CreateEnum
CREATE TYPE "CallOutcome" AS ENUM ('REACHED', 'WILL_COME', 'WRONG_NUMBER', 'MOVED_AWAY', 'REFUSED');

-- CreateTable
CREATE TABLE "clinic" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "settings" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "clinic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "child" (
    "id" TEXT NOT NULL,
    "reg_no" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dob" DATE NOT NULL,
    "sex" "Sex" NOT NULL,
    "guardian_name" TEXT NOT NULL,
    "guardian_phone" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "abha_number" TEXT,
    "birth_weight_grams" INTEGER,
    "consent_at" TIMESTAMP(3) NOT NULL,
    "consent_notice_version" TEXT NOT NULL,
    "status" "ChildStatus" NOT NULL DEFAULT 'ACTIVE',
    "anonymised" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "child_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vaccine" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "notes" TEXT,

    CONSTRAINT "vaccine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_row" (
    "id" TEXT NOT NULL,
    "vaccine_id" TEXT NOT NULL,
    "dose_no" INTEGER NOT NULL,
    "earliest_days" INTEGER NOT NULL,
    "recommended_days" INTEGER NOT NULL,
    "latest_days" INTEGER,
    "min_gap_days" INTEGER,
    "requires_dose_id" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "schedule_row_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dose" (
    "id" TEXT NOT NULL,
    "child_id" TEXT NOT NULL,
    "schedule_row_id" TEXT NOT NULL,
    "given_on" DATE NOT NULL,
    "batch_id" TEXT,
    "site" TEXT NOT NULL,
    "given_by" TEXT NOT NULL,
    "notes" TEXT,
    "corrects_dose_id" TEXT,
    "correction_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dose_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batch" (
    "id" TEXT NOT NULL,
    "vaccine_id" TEXT NOT NULL,
    "batch_no" TEXT NOT NULL,
    "expiry" DATE NOT NULL,
    "qty_received" INTEGER NOT NULL,
    "qty_wasted" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "adverse_event" (
    "id" TEXT NOT NULL,
    "dose_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "Severity" NOT NULL,
    "reported_by" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "adverse_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "call_log" (
    "id" TEXT NOT NULL,
    "child_id" TEXT NOT NULL,
    "schedule_row_id" TEXT,
    "called_by" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcome" "CallOutcome" NOT NULL,
    "next_follow_up" DATE,
    "note" TEXT,

    CONSTRAINT "call_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "meta" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_phone_key" ON "user"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "child_reg_no_key" ON "child"("reg_no");

-- CreateIndex
CREATE INDEX "child_status_dob_idx" ON "child"("status", "dob");

-- CreateIndex
CREATE INDEX "child_area_idx" ON "child"("area");

-- CreateIndex
CREATE UNIQUE INDEX "vaccine_code_key" ON "vaccine"("code");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_row_vaccine_id_dose_no_key" ON "schedule_row"("vaccine_id", "dose_no");

-- CreateIndex
CREATE UNIQUE INDEX "dose_corrects_dose_id_key" ON "dose"("corrects_dose_id");

-- CreateIndex
CREATE INDEX "dose_child_id_idx" ON "dose"("child_id");

-- CreateIndex
CREATE INDEX "dose_schedule_row_id_idx" ON "dose"("schedule_row_id");

-- CreateIndex
CREATE INDEX "dose_given_on_idx" ON "dose"("given_on");

-- CreateIndex
CREATE UNIQUE INDEX "batch_vaccine_id_batch_no_key" ON "batch"("vaccine_id", "batch_no");

-- CreateIndex
CREATE INDEX "adverse_event_dose_id_idx" ON "adverse_event"("dose_id");

-- CreateIndex
CREATE INDEX "call_log_child_id_at_idx" ON "call_log"("child_id", "at");

-- CreateIndex
CREATE INDEX "call_log_next_follow_up_idx" ON "call_log"("next_follow_up");

-- CreateIndex
CREATE INDEX "audit_log_at_idx" ON "audit_log"("at");

-- CreateIndex
CREATE INDEX "audit_log_entity_entity_id_idx" ON "audit_log"("entity", "entity_id");

-- AddForeignKey
ALTER TABLE "schedule_row" ADD CONSTRAINT "schedule_row_vaccine_id_fkey" FOREIGN KEY ("vaccine_id") REFERENCES "vaccine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_row" ADD CONSTRAINT "schedule_row_requires_dose_id_fkey" FOREIGN KEY ("requires_dose_id") REFERENCES "schedule_row"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose" ADD CONSTRAINT "dose_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose" ADD CONSTRAINT "dose_schedule_row_id_fkey" FOREIGN KEY ("schedule_row_id") REFERENCES "schedule_row"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose" ADD CONSTRAINT "dose_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose" ADD CONSTRAINT "dose_given_by_fkey" FOREIGN KEY ("given_by") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose" ADD CONSTRAINT "dose_corrects_dose_id_fkey" FOREIGN KEY ("corrects_dose_id") REFERENCES "dose"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch" ADD CONSTRAINT "batch_vaccine_id_fkey" FOREIGN KEY ("vaccine_id") REFERENCES "vaccine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adverse_event" ADD CONSTRAINT "adverse_event_dose_id_fkey" FOREIGN KEY ("dose_id") REFERENCES "dose"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adverse_event" ADD CONSTRAINT "adverse_event_reported_by_fkey" FOREIGN KEY ("reported_by") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_log" ADD CONSTRAINT "call_log_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_log" ADD CONSTRAINT "call_log_schedule_row_id_fkey" FOREIGN KEY ("schedule_row_id") REFERENCES "schedule_row"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_log" ADD CONSTRAINT "call_log_called_by_fkey" FOREIGN KEY ("called_by") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A recorded dose is never changed or deleted. Errors are fixed by a new row
-- with corrects_dose_id and a reason.
CREATE FUNCTION "forbid_dose_change"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'dose rows are append-only; record a correction instead';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "dose_append_only"
  BEFORE UPDATE OR DELETE ON "dose"
  FOR EACH ROW EXECUTE FUNCTION "forbid_dose_change"();

ALTER TABLE "dose" ADD CONSTRAINT "dose_correction_has_reason" CHECK (
  ("corrects_dose_id" IS NULL AND "correction_reason" IS NULL)
  OR ("corrects_dose_id" IS NOT NULL AND length(btrim("correction_reason")) > 0 AND "correction_reason" IS NOT NULL)
);
