-- AlterTable
ALTER TABLE "Setting" ADD COLUMN "activeProfileId" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Application" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "profileId" TEXT,
    "companyId" TEXT NOT NULL,
    "countryId" TEXT,
    "cityId" TEXT,
    "remotePossible" BOOLEAN NOT NULL DEFAULT false,
    "sector" TEXT,
    "jobUrl" TEXT,
    "source" TEXT,
    "discoveredAt" DATETIME,
    "appliedAt" DATETIME,
    "deadline" DATETIME,
    "potentialStartDate" DATETIME,
    "durationMonths" INTEGER,
    "salaryAmount" REAL,
    "salaryCurrency" TEXT DEFAULT 'EUR',
    "statusId" TEXT NOT NULL,
    "nextAction" TEXT,
    "nextActionDate" DATETIME,
    "followUpCount" INTEGER NOT NULL DEFAULT 0,
    "lastInteractionAt" DATETIME,
    "notes" TEXT,
    "interviewPrepNotes" TEXT,
    "interviewChecklist" TEXT,
    "applicationType" TEXT NOT NULL DEFAULT 'ADVERTISED',
    "outreachChannel" TEXT,
    "recipientName" TEXT,
    "recipientValue" TEXT,
    "targetRole" TEXT,
    "companyResearch" TEXT,
    "messageDraft" TEXT,
    "followUpAt" DATETIME,
    "aiChatHistory" TEXT,
    "deletedAt" DATETIME,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Application_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Application_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Application_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Application_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Application_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "PipelineStage" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Application" ("aiChatHistory", "applicationType", "appliedAt", "cityId", "companyId", "companyResearch", "countryId", "createdAt", "deadline", "deletedAt", "discoveredAt", "durationMonths", "followUpAt", "followUpCount", "id", "interviewChecklist", "interviewPrepNotes", "isDemo", "jobUrl", "lastInteractionAt", "messageDraft", "nextAction", "nextActionDate", "notes", "outreachChannel", "potentialStartDate", "recipientName", "recipientValue", "remotePossible", "salaryAmount", "salaryCurrency", "sector", "source", "statusId", "targetRole", "title", "updatedAt") SELECT "aiChatHistory", "applicationType", "appliedAt", "cityId", "companyId", "companyResearch", "countryId", "createdAt", "deadline", "deletedAt", "discoveredAt", "durationMonths", "followUpAt", "followUpCount", "id", "interviewChecklist", "interviewPrepNotes", "isDemo", "jobUrl", "lastInteractionAt", "messageDraft", "nextAction", "nextActionDate", "notes", "outreachChannel", "potentialStartDate", "recipientName", "recipientValue", "remotePossible", "salaryAmount", "salaryCurrency", "sector", "source", "statusId", "targetRole", "title", "updatedAt" FROM "Application";
DROP TABLE "Application";
ALTER TABLE "new_Application" RENAME TO "Application";
CREATE INDEX "Application_profileId_idx" ON "Application"("profileId");
CREATE INDEX "Application_companyId_idx" ON "Application"("companyId");
CREATE INDEX "Application_statusId_idx" ON "Application"("statusId");
CREATE INDEX "Application_deadline_idx" ON "Application"("deadline");
CREATE INDEX "Application_nextActionDate_idx" ON "Application"("nextActionDate");
CREATE INDEX "Application_deletedAt_idx" ON "Application"("deletedAt");
CREATE TABLE "new_DiscoveredJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT,
    "canonicalUrl" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceJobId" TEXT,
    "title" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "city" TEXT,
    "country" TEXT,
    "remoteType" TEXT,
    "salaryAmount" REAL,
    "salaryCurrency" TEXT,
    "employmentType" TEXT,
    "postedAt" DATETIME,
    "description" TEXT,
    "matchScore" INTEGER,
    "matchLabel" TEXT,
    "eligibilityStatus" TEXT,
    "dismissed" BOOLEAN NOT NULL DEFAULT false,
    "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DiscoveredJob_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_DiscoveredJob" ("canonicalUrl", "city", "company", "country", "description", "dismissed", "eligibilityStatus", "employmentType", "firstSeenAt", "id", "lastSeenAt", "matchLabel", "matchScore", "postedAt", "providerId", "remoteType", "salaryAmount", "salaryCurrency", "source", "sourceJobId", "title", "url") SELECT "canonicalUrl", "city", "company", "country", "description", "dismissed", "eligibilityStatus", "employmentType", "firstSeenAt", "id", "lastSeenAt", "matchLabel", "matchScore", "postedAt", "providerId", "remoteType", "salaryAmount", "salaryCurrency", "source", "sourceJobId", "title", "url" FROM "DiscoveredJob";
DROP TABLE "DiscoveredJob";
ALTER TABLE "new_DiscoveredJob" RENAME TO "DiscoveredJob";
CREATE INDEX "DiscoveredJob_profileId_idx" ON "DiscoveredJob"("profileId");
CREATE INDEX "DiscoveredJob_providerId_idx" ON "DiscoveredJob"("providerId");
CREATE INDEX "DiscoveredJob_firstSeenAt_idx" ON "DiscoveredJob"("firstSeenAt");
CREATE INDEX "DiscoveredJob_matchScore_idx" ON "DiscoveredJob"("matchScore");
CREATE INDEX "DiscoveredJob_dismissed_idx" ON "DiscoveredJob"("dismissed");
CREATE UNIQUE INDEX "DiscoveredJob_profileId_canonicalUrl_key" ON "DiscoveredJob"("profileId", "canonicalUrl");
CREATE TABLE "new_Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "version" TEXT,
    "filePath" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "applicationId" TEXT,
    "companyId" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Document_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Document_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Document_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Document" ("applicationId", "category", "companyId", "createdAt", "filePath", "fileSize", "id", "mimeType", "name", "notes", "updatedAt", "version") SELECT "applicationId", "category", "companyId", "createdAt", "filePath", "fileSize", "id", "mimeType", "name", "notes", "updatedAt", "version" FROM "Document";
DROP TABLE "Document";
ALTER TABLE "new_Document" RENAME TO "Document";
CREATE INDEX "Document_profileId_idx" ON "Document"("profileId");
CREATE INDEX "Document_category_idx" ON "Document"("category");
CREATE TABLE "new_Lead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'ADVERTISED',
    "url" TEXT,
    "company" TEXT,
    "role" TEXT,
    "note" TEXT,
    "country" TEXT,
    "city" TEXT,
    "description" TEXT,
    "channel" TEXT,
    "contactName" TEXT,
    "contactValue" TEXT,
    "source" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Lead_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Lead" ("channel", "city", "company", "contactName", "contactValue", "country", "createdAt", "description", "id", "kind", "note", "role", "source", "status", "updatedAt", "url") SELECT "channel", "city", "company", "contactName", "contactValue", "country", "createdAt", "description", "id", "kind", "note", "role", "source", "status", "updatedAt", "url" FROM "Lead";
DROP TABLE "Lead";
ALTER TABLE "new_Lead" RENAME TO "Lead";
CREATE INDEX "Lead_profileId_idx" ON "Lead"("profileId");
CREATE INDEX "Lead_status_idx" ON "Lead"("status");
CREATE INDEX "Lead_kind_idx" ON "Lead"("kind");
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");
CREATE TABLE "new_McpActivity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT,
    "tool" TEXT NOT NULL,
    "created" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "listed" INTEGER,
    "detail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "McpActivity_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_McpActivity" ("created", "createdAt", "detail", "id", "listed", "rejected", "skipped", "tool") SELECT "created", "createdAt", "detail", "id", "listed", "rejected", "skipped", "tool" FROM "McpActivity";
DROP TABLE "McpActivity";
ALTER TABLE "new_McpActivity" RENAME TO "McpActivity";
CREATE INDEX "McpActivity_profileId_idx" ON "McpActivity"("profileId");
CREATE INDEX "McpActivity_createdAt_idx" ON "McpActivity"("createdAt");
CREATE TABLE "new_Profile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL DEFAULT 'Mon profil',
    "firstName" TEXT,
    "lastName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "location" TEXT,
    "headline" TEXT,
    "summary" TEXT,
    "linkedinUrl" TEXT,
    "githubUrl" TEXT,
    "portfolioUrl" TEXT,
    "educationLevel" TEXT,
    "fieldOfStudy" TEXT,
    "graduationYear" INTEGER,
    "yearsOfExperience" INTEGER NOT NULL DEFAULT 0,
    "experiences" TEXT,
    "educationHistory" TEXT,
    "projects" TEXT,
    "skills" TEXT,
    "languages" TEXT,
    "workAuthorization" TEXT,
    "availabilityNote" TEXT,
    "availabilityStart" DATETIME,
    "availabilityEnd" DATETIME,
    "minDurationWeeks" INTEGER,
    "maxDurationWeeks" INTEGER,
    "cvDocumentId" TEXT,
    "cvRawText" TEXT,
    "cvParsedAt" DATETIME,
    "coverLetterReference" TEXT,
    "coverLetterReferenceDocumentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Profile" ("availabilityEnd", "availabilityNote", "availabilityStart", "coverLetterReference", "coverLetterReferenceDocumentId", "cvDocumentId", "cvParsedAt", "cvRawText", "educationHistory", "educationLevel", "email", "experiences", "fieldOfStudy", "firstName", "githubUrl", "graduationYear", "headline", "id", "languages", "lastName", "linkedinUrl", "location", "maxDurationWeeks", "minDurationWeeks", "phone", "portfolioUrl", "projects", "skills", "summary", "updatedAt", "workAuthorization", "yearsOfExperience") SELECT "availabilityEnd", "availabilityNote", "availabilityStart", "coverLetterReference", "coverLetterReferenceDocumentId", "cvDocumentId", "cvParsedAt", "cvRawText", "educationHistory", "educationLevel", "email", "experiences", "fieldOfStudy", "firstName", "githubUrl", "graduationYear", "headline", "id", "languages", "lastName", "linkedinUrl", "location", "maxDurationWeeks", "minDurationWeeks", "phone", "portfolioUrl", "projects", "skills", "summary", "updatedAt", "workAuthorization", "yearsOfExperience" FROM "Profile";
DROP TABLE "Profile";
ALTER TABLE "new_Profile" RENAME TO "Profile";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill: every pre-existing row belonged to the single candidate profile.
-- On a fresh database there is none yet, so create the default workspace first.
INSERT INTO "Profile" ("id", "name", "yearsOfExperience", "skills", "languages", "experiences", "educationHistory", "projects", "createdAt", "updatedAt")
SELECT 'singleton', 'Mon profil', 0, '[]', '[]', '[]', '[]', '[]', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Profile");

UPDATE "Profile"
SET "name" = TRIM(COALESCE("firstName", '') || ' ' || COALESCE("lastName", ''))
WHERE "id" = 'singleton'
  AND TRIM(COALESCE("firstName", '') || ' ' || COALESCE("lastName", '')) <> '';

UPDATE "Application"   SET "profileId" = 'singleton' WHERE "profileId" IS NULL;
UPDATE "Document"      SET "profileId" = 'singleton' WHERE "profileId" IS NULL;
UPDATE "Lead"          SET "profileId" = 'singleton' WHERE "profileId" IS NULL;
UPDATE "DiscoveredJob" SET "profileId" = 'singleton' WHERE "profileId" IS NULL;
UPDATE "McpActivity"   SET "profileId" = 'singleton' WHERE "profileId" IS NULL;

UPDATE "Setting" SET "activeProfileId" = 'singleton' WHERE "id" = 'singleton' AND "activeProfileId" IS NULL;
