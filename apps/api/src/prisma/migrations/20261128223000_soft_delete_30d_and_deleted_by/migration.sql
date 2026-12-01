-- 30-Day Soft Delete & Audit DeletedBy Attribution
-- Adds deletedAt (Organization, Application, Interview) and deletedById (6 models),
-- and converts Organization.slug & Application(candidateId, jobId) to Partial Unique Indexes.

ALTER TABLE "organization"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedById" TEXT;

ALTER TABLE "job"
  ADD COLUMN IF NOT EXISTS "deletedById" TEXT;

ALTER TABLE "candidate"
  ADD COLUMN IF NOT EXISTS "deletedById" TEXT;

ALTER TABLE "application"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedById" TEXT;

ALTER TABLE "interview"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedById" TEXT;

ALTER TABLE "tracking_link"
  ADD COLUMN IF NOT EXISTS "deletedById" TEXT;

ALTER TABLE "organization" DROP CONSTRAINT IF EXISTS "organization_slug_key";
DROP INDEX IF EXISTS "organization_slug_key";

CREATE UNIQUE INDEX IF NOT EXISTS "uq_organization_slug_active"
  ON "organization" ("slug")
  WHERE "deletedAt" IS NULL;

ALTER TABLE "application" DROP CONSTRAINT IF EXISTS "application_candidateId_jobId_key";
DROP INDEX IF EXISTS "application_candidateId_jobId_key";

CREATE UNIQUE INDEX IF NOT EXISTS "uq_application_candidate_job_active"
  ON "application" ("candidateId", "jobId")
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "organization_deletedAt_idx"
  ON "organization" ("deletedAt");

CREATE INDEX IF NOT EXISTS "organization_slug_deletedAt_idx"
  ON "organization" ("slug", "deletedAt");

CREATE INDEX IF NOT EXISTS "application_organizationId_deletedAt_createdAt_idx"
  ON "application" ("organizationId", "deletedAt", "createdAt");

CREATE INDEX IF NOT EXISTS "application_candidateId_jobId_deletedAt_idx"
  ON "application" ("candidateId", "jobId", "deletedAt");

CREATE INDEX IF NOT EXISTS "interview_organizationId_deletedAt_scheduledAt_idx"
  ON "interview" ("organizationId", "deletedAt", "scheduledAt");

CREATE INDEX IF NOT EXISTS "interview_applicationId_deletedAt_idx"
  ON "interview" ("applicationId", "deletedAt");
