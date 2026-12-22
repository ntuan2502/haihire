-- AlterTable: track user email verification timestamp
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);

-- Backfill existing accounts so Wave 1 rollout never locks out existing users
UPDATE "user"
SET "emailVerifiedAt" = COALESCE("createdAt", CURRENT_TIMESTAMP)
WHERE "emailVerifiedAt" IS NULL;

-- CreateEnum: single-use user action token types
DO $$
BEGIN
  CREATE TYPE "UserActionTokenType" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable: hashed one-time tokens for email verification & password resets
CREATE TABLE IF NOT EXISTS "user_action_token" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "UserActionTokenType" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_action_token_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_action_token_tokenHash_key" ON "user_action_token"("tokenHash");
CREATE INDEX IF NOT EXISTS "user_action_token_userId_type_consumedAt_expiresAt_idx" ON "user_action_token"("userId", "type", "consumedAt", "expiresAt");
CREATE INDEX IF NOT EXISTS "user_action_token_expiresAt_idx" ON "user_action_token"("expiresAt");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_action_token_userId_fkey'
  ) THEN
    ALTER TABLE "user_action_token"
      ADD CONSTRAINT "user_action_token_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "user"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Grant DML permissions to RLS runtime role if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'haihire_rls_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_action_token" TO "haihire_rls_user";
  END IF;
END $$;
