BEGIN;

CREATE TYPE "case_kind" AS ENUM ('repair', 'guide');

ALTER TABLE "failure_cases"
  ADD COLUMN "slug" VARCHAR(96),
  ADD COLUMN "title" VARCHAR(140) NOT NULL DEFAULT '',
  ADD COLUMN "summary" VARCHAR(320) NOT NULL DEFAULT '',
  ADD COLUMN "kind" "case_kind" NOT NULL DEFAULT 'repair',
  ADD COLUMN "category" VARCHAR(80) NOT NULL DEFAULT '',
  ADD COLUMN "details" JSONB NOT NULL DEFAULT '{}';

CREATE UNIQUE INDEX "failure_cases_slug_key" ON "failure_cases"("slug");

COMMIT;
