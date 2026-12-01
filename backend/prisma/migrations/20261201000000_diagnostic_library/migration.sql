BEGIN;

CREATE TYPE "case_outcome" AS ENUM ('open', 'resolved', 'unresolved');
CREATE TYPE "feedback_choice" AS ENUM ('useful', 'not_applicable');

ALTER TABLE "failure_cases"
  ADD COLUMN "variant" VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN "checks" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "verification" VARCHAR(1000) NOT NULL DEFAULT '',
  ADD COLUMN "outcome" "case_outcome" NOT NULL DEFAULT 'open',
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "reviewed_at" TIMESTAMPTZ(3),
  ADD COLUMN "reviewed_model" JSONB;

CREATE TABLE "case_feedback" (
  "case_id" TEXT NOT NULL REFERENCES "failure_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "revision" INTEGER NOT NULL,
  "user_id" UUID NOT NULL,
  "choice" "feedback_choice" NOT NULL,
  CONSTRAINT "case_feedback_pkey" PRIMARY KEY ("case_id", "revision", "user_id")
);

ALTER TABLE "case_feedback" ENABLE ROW LEVEL SECURITY;

COMMIT;
