-- A correction can now say "this dose was never given", and a dose can be one
-- recorded from the family's card rather than given here.
ALTER TABLE "dose" ADD COLUMN "cancelled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "dose" ADD COLUMN "given_elsewhere" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "dose" ADD CONSTRAINT "dose_cancel_is_a_correction" CHECK (
  NOT "cancelled" OR "corrects_dose_id" IS NOT NULL
);

-- Registration numbers.
CREATE SEQUENCE "child_reg_no_seq";
