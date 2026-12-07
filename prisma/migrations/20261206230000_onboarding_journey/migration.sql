-- First-run journey: when it was finished, and when it was hidden.
ALTER TABLE "User" ADD COLUMN "onboardingCompletedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "onboardingDismissedAt" TIMESTAMP(3);

-- Accounts that already have a ready application (an offer with both a cover
-- letter and a generated CV) have done what the journey leads to: they are
-- marked finished so sign-in does not send them through it.
UPDATE "User" AS account
SET "onboardingCompletedAt" = CURRENT_TIMESTAMP
WHERE EXISTS (
  SELECT 1
  FROM "Application" AS application
  JOIN "CoverLetter" AS letter ON letter."applicationId" = application."id"
  JOIN "GeneratedCv" AS cv ON cv."applicationId" = application."id"
  WHERE application."userId" = account."id" AND application."deletedAt" IS NULL
);
