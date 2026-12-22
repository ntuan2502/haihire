-- Add organization-configurable rejected application retention window (Law 91/2025/QH15 Art. 25(1))
ALTER TABLE "organization"
  ADD COLUMN IF NOT EXISTS "rejectedApplicationRetentionDays" INTEGER NOT NULL DEFAULT 30;

-- Composite index supporting daily rejected non-consenting application purge scans
CREATE INDEX IF NOT EXISTS "application_organizationId_stage_talentPoolConsent_deletedAt_idx"
  ON "application" ("organizationId", "stage", "talentPoolConsent", "deletedAt");
