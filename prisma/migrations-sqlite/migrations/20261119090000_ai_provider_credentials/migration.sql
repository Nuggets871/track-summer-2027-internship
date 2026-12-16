-- Per-account AI credentials (bring your own key).
--
-- Before: one global-ish `deepseekApiKey` column, read through a legacy
-- `Setting` row that belonged to no account.
-- After: each account stores its provider, key, model and (for a custom
-- endpoint) a base URL, so one person's key is never used by another.
--
-- Existing keys move to `aiApiKey`; the old column stays, unused, so nothing
-- is lost if this migration is rolled back.

ALTER TABLE "Setting" ADD COLUMN "aiApiKey" TEXT;
ALTER TABLE "Setting" ADD COLUMN "aiModel" TEXT;
ALTER TABLE "Setting" ADD COLUMN "aiBaseUrl" TEXT;

UPDATE "Setting" SET "aiApiKey" = "deepseekApiKey" WHERE "deepseekApiKey" IS NOT NULL AND "aiApiKey" IS NULL;
