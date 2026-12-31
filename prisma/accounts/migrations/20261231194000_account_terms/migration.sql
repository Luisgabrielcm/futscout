-- Dedicated account database only. No catalogue tables.
BEGIN;
ALTER TABLE "User" ADD COLUMN "termsVersion" TEXT;
ALTER TABLE "User" ADD COLUMN "termsAcceptedAt" TIMESTAMPTZ(3);
COMMIT;
