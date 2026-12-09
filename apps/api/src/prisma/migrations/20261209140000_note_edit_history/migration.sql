-- Add optional JSONB edit history audit trail for application & candidate notes
ALTER TABLE "application_note" ADD COLUMN IF NOT EXISTS "editHistory" JSONB;
ALTER TABLE "candidate_note" ADD COLUMN IF NOT EXISTS "editHistory" JSONB;
