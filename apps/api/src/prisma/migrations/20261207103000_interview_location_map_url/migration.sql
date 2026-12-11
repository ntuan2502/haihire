-- Add optional Google Maps URL for in-person (OFFICE) interviews
ALTER TABLE "interview" ADD COLUMN IF NOT EXISTS "locationMapUrl" TEXT;
