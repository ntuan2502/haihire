-- Add legal consent & terms acceptance audit fields (Phase 1 compliance)
ALTER TABLE "user"
  ADD COLUMN "termsAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "termsVersion" TEXT,
  ADD COLUMN "privacyAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "privacyVersion" TEXT;

ALTER TABLE "application"
  ADD COLUMN "privacyConsentAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "privacyConsentVersion" TEXT,
  ADD COLUMN "talentPoolConsent" BOOLEAN NOT NULL DEFAULT false;
