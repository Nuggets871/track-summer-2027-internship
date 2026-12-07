-- The language new cover letters and CVs start in, per account.
ALTER TABLE "Setting" ADD COLUMN "documentLanguage" TEXT NOT NULL DEFAULT 'FR';
