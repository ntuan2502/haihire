-- Wave 2 [H-07]: Enforce unique indexes on lazy-seeded system email templates
-- and default job pipeline stages so concurrent requests cannot create duplicates.

-- Deduplicate any existing duplicate system email templates cleanly before indexing.
DELETE FROM "email_template" a
USING "email_template" b
WHERE a."isSystem" = true
  AND b."isSystem" = true
  AND a."organizationId" = b."organizationId"
  AND a."type" = b."type"
  AND (
    a."createdAt" > b."createdAt"
    OR (a."createdAt" = b."createdAt" AND a."id" > b."id")
  );

CREATE UNIQUE INDEX IF NOT EXISTS "uq_email_template_org_type_system"
  ON "email_template" ("organizationId", "type")
  WHERE "isSystem" = true;

ALTER TABLE "pipeline_stage"
  ADD COLUMN IF NOT EXISTS "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- Deduplicate any existing duplicate default pipeline stages per job/category.
DELETE FROM "pipeline_stage" a
USING "pipeline_stage" b
WHERE a."isDefault" = true
  AND b."isDefault" = true
  AND a."jobId" IS NOT NULL
  AND a."organizationId" = b."organizationId"
  AND a."jobId" = b."jobId"
  AND a."category" = b."category"
  AND (
    a."createdAt" > b."createdAt"
    OR (a."createdAt" = b."createdAt" AND a."id" > b."id")
  );

CREATE UNIQUE INDEX IF NOT EXISTS "uq_pipeline_stage_default_job_category"
  ON "pipeline_stage" ("organizationId", "jobId", "category")
  WHERE "isDefault" = true AND "jobId" IS NOT NULL;
