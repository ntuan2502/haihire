-- Structured Job compensation period & negotiable flag
-- Preserves existing salaryRange rows via idempotent SQL backfill

DO $$ BEGIN
  CREATE TYPE "SalaryPeriod" AS ENUM ('YEAR', 'MONTH', 'HOUR');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "job"
  ADD COLUMN IF NOT EXISTS "salaryPeriod" "SalaryPeriod",
  ADD COLUMN IF NOT EXISTS "salaryNegotiable" BOOLEAN NOT NULL DEFAULT false;

UPDATE "job"
SET "salaryNegotiable" = true
WHERE "salaryNegotiable" = false
  AND LOWER(BTRIM(COALESCE("salaryRange", ''))) ~ '^(negotiable|thỏa\s*thuận|thoả\s*thuận)$';

UPDATE "job"
SET "salaryPeriod" = CASE
  WHEN LOWER(COALESCE("salaryRange", '')) ~ '/\s*(year|yearly|annual|annually|yr|năm)\s*$' THEN 'YEAR'::"SalaryPeriod"
  WHEN LOWER(COALESCE("salaryRange", '')) ~ '/\s*(month|monthly|mo|tháng)\s*$' THEN 'MONTH'::"SalaryPeriod"
  WHEN LOWER(COALESCE("salaryRange", '')) ~ '/\s*(hour|hourly|hr|giờ)\s*$' THEN 'HOUR'::"SalaryPeriod"
  ELSE NULL
END
WHERE "salaryPeriod" IS NULL
  AND "salaryNegotiable" = false
  AND "salaryRange" IS NOT NULL;
