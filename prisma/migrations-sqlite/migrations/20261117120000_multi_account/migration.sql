-- Multi-account migration.
--
-- Before: one Setting singleton and a list of Profile rows, all shared by
-- whoever could reach the app.
-- After: one User is one fully isolated space, and every personal row points
-- at its owner.
--
-- Data is moved, never dropped: each existing Profile becomes a User (keeping
-- its id, so every foreign key can be repointed by a plain UPDATE), and the
-- existing Setting row is attached to the first user. The accounts created
-- this way have no password yet; the app asks for one at first sign-in
-- (see src/lib/auth/legacy.ts).

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "emailVerifiedAt" DATETIME,
    "firstName" TEXT,
    "lastName" TEXT,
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
    "readAlertIds" TEXT,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastActiveDay" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuthToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RateLimitHit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "XpEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "key" TEXT,
    "day" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "XpEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BadgeAward" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "badgeKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BadgeAward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyActivity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "actions" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "DailyActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- Carry every existing Profile over as a User, keeping its id.
-- The password hash is a sentinel the app recognises: these accounts must set
-- a password before they can sign in.
-- ---------------------------------------------------------------------------
INSERT INTO "User" (
    "id", "email", "passwordHash", "name",
    "firstName", "lastName", "phone", "location", "headline", "summary",
    "linkedinUrl", "githubUrl", "portfolioUrl",
    "educationLevel", "fieldOfStudy", "graduationYear", "yearsOfExperience",
    "experiences", "educationHistory", "projects", "skills", "languages",
    "workAuthorization", "availabilityNote", "availabilityStart", "availabilityEnd",
    "minDurationWeeks", "maxDurationWeeks",
    "cvDocumentId", "cvRawText", "cvParsedAt",
    "coverLetterReference", "coverLetterReferenceDocumentId",
    "readAlertIds", "createdAt", "updatedAt"
)
SELECT
    "id",
    -- A profile may have no address; the id keeps the unique constraint happy
    -- and the app asks for the real one at first sign-in.
    COALESCE(NULLIF(TRIM("email"), ''), "id" || '@legacy.local'),
    '!legacy-account',
    COALESCE(NULLIF(TRIM("name"), ''), TRIM(COALESCE("firstName", '') || ' ' || COALESCE("lastName", ''))),
    "firstName", "lastName", "phone", "location", "headline", "summary",
    "linkedinUrl", "githubUrl", "portfolioUrl",
    "educationLevel", "fieldOfStudy", "graduationYear", "yearsOfExperience",
    "experiences", "educationHistory", "projects", "skills", "languages",
    "workAuthorization", "availabilityNote", "availabilityStart", "availabilityEnd",
    "minDurationWeeks", "maxDurationWeeks",
    "cvDocumentId", "cvRawText", "cvParsedAt",
    "coverLetterReference", "coverLetterReferenceDocumentId",
    "readAlertIds", "createdAt", "updatedAt"
FROM "Profile";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Application" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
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
    CONSTRAINT "Application_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Application_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Application_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Application_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Application_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "PipelineStage" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Application" ("id", "title", "userId", "companyId", "countryId", "cityId", "remotePossible", "sector", "jobUrl", "source", "discoveredAt", "appliedAt", "deadline", "potentialStartDate", "durationMonths", "salaryAmount", "salaryCurrency", "statusId", "nextAction", "nextActionDate", "followUpCount", "lastInteractionAt", "notes", "interviewPrepNotes", "interviewChecklist", "applicationType", "outreachChannel", "recipientName", "recipientValue", "targetRole", "companyResearch", "messageDraft", "followUpAt", "aiChatHistory", "deletedAt", "isDemo", "createdAt", "updatedAt")
SELECT "id", "title", "profileId", "companyId", "countryId", "cityId", "remotePossible", "sector", "jobUrl", "source", "discoveredAt", "appliedAt", "deadline", "potentialStartDate", "durationMonths", "salaryAmount", "salaryCurrency", "statusId", "nextAction", "nextActionDate", "followUpCount", "lastInteractionAt", "notes", "interviewPrepNotes", "interviewChecklist", "applicationType", "outreachChannel", "recipientName", "recipientValue", "targetRole", "companyResearch", "messageDraft", "followUpAt", "aiChatHistory", "deletedAt", "isDemo", "createdAt", "updatedAt" FROM "Application";
DROP TABLE "Application";
ALTER TABLE "new_Application" RENAME TO "Application";
CREATE INDEX "Application_userId_idx" ON "Application"("userId");
CREATE INDEX "Application_companyId_idx" ON "Application"("companyId");
CREATE INDEX "Application_statusId_idx" ON "Application"("statusId");
CREATE INDEX "Application_deadline_idx" ON "Application"("deadline");
CREATE INDEX "Application_nextActionDate_idx" ON "Application"("nextActionDate");
CREATE INDEX "Application_deletedAt_idx" ON "Application"("deletedAt");
CREATE TABLE "new_Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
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
    CONSTRAINT "Document_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Document_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Document_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Document" ("id", "userId", "name", "category", "version", "filePath", "fileSize", "mimeType", "applicationId", "companyId", "notes", "createdAt", "updatedAt")
SELECT "id", "profileId", "name", "category", "version", "filePath", "fileSize", "mimeType", "applicationId", "companyId", "notes", "createdAt", "updatedAt" FROM "Document";
DROP TABLE "Document";
ALTER TABLE "new_Document" RENAME TO "Document";
CREATE INDEX "Document_userId_idx" ON "Document"("userId");
CREATE INDEX "Document_category_idx" ON "Document"("category");
CREATE TABLE "new_Lead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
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
    CONSTRAINT "Lead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Lead" ("id", "userId", "kind", "url", "company", "role", "note", "country", "city", "description", "channel", "contactName", "contactValue", "source", "status", "createdAt", "updatedAt")
SELECT "id", "profileId", "kind", "url", "company", "role", "note", "country", "city", "description", "channel", "contactName", "contactValue", "source", "status", "createdAt", "updatedAt" FROM "Lead";
DROP TABLE "Lead";
ALTER TABLE "new_Lead" RENAME TO "Lead";
CREATE INDEX "Lead_userId_idx" ON "Lead"("userId");
CREATE INDEX "Lead_status_idx" ON "Lead"("status");
CREATE INDEX "Lead_kind_idx" ON "Lead"("kind");
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");
CREATE TABLE "new_McpActivity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "created" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "listed" INTEGER,
    "detail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "McpActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_McpActivity" ("id", "userId", "tool", "created", "skipped", "rejected", "listed", "detail", "createdAt")
SELECT "id", "profileId", "tool", "created", "skipped", "rejected", "listed", "detail", "createdAt" FROM "McpActivity";
DROP TABLE "McpActivity";
ALTER TABLE "new_McpActivity" RENAME TO "McpActivity";
CREATE INDEX "McpActivity_userId_idx" ON "McpActivity"("userId");
CREATE INDEX "McpActivity_createdAt_idx" ON "McpActivity"("createdAt");

-- The single Setting row becomes the first user's settings. Its AI key is
-- personal data, so it is attached to that user and to nobody else.
CREATE TABLE "new_Setting" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "searchPeriodStart" DATETIME,
    "searchPeriodEnd" DATETIME,
    "preferredCountries" TEXT,
    "preferredSectors" TEXT,
    "preferredCurrencies" TEXT,
    "sourceOptions" TEXT,
    "theme" TEXT NOT NULL DEFAULT 'system',
    "followUpRuleDays" INTEGER NOT NULL DEFAULT 7,
    "staleOpportunityDays" INTEGER NOT NULL DEFAULT 14,
    "deadlineWarningDays" INTEGER NOT NULL DEFAULT 3,
    "weeklyGoal" INTEGER NOT NULL DEFAULT 5,
    "aiProvider" TEXT NOT NULL DEFAULT 'deepseek',
    "deepseekApiKey" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Setting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Setting" ("id", "userId", "searchPeriodStart", "searchPeriodEnd", "preferredCountries", "preferredSectors", "preferredCurrencies", "sourceOptions", "theme", "followUpRuleDays", "staleOpportunityDays", "deadlineWarningDays", "aiProvider", "deepseekApiKey", "updatedAt")
SELECT "id", (SELECT "id" FROM "User" ORDER BY "createdAt" ASC LIMIT 1), "searchPeriodStart", "searchPeriodEnd", "preferredCountries", "preferredSectors", "preferredCurrencies", "sourceOptions", "theme", "followUpRuleDays", "staleOpportunityDays", "deadlineWarningDays", "aiProvider", "deepseekApiKey", "updatedAt"
FROM "Setting"
WHERE (SELECT COUNT(*) FROM "User") > 0;
DROP TABLE "Setting";
ALTER TABLE "new_Setting" RENAME TO "Setting";
CREATE UNIQUE INDEX "Setting_userId_key" ON "Setting"("userId");

DROP TABLE "Profile";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AuthToken_tokenHash_key" ON "AuthToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AuthToken_userId_idx" ON "AuthToken"("userId");

-- CreateIndex
CREATE INDEX "AuthToken_expiresAt_idx" ON "AuthToken"("expiresAt");

-- CreateIndex
CREATE INDEX "RateLimitHit_key_createdAt_idx" ON "RateLimitHit"("key", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "XpEvent_key_key" ON "XpEvent"("key");

-- CreateIndex
CREATE INDEX "XpEvent_userId_createdAt_idx" ON "XpEvent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "BadgeAward_userId_idx" ON "BadgeAward"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BadgeAward_userId_badgeKey_key" ON "BadgeAward"("userId", "badgeKey");

-- CreateIndex
CREATE INDEX "DailyActivity_userId_day_idx" ON "DailyActivity"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "DailyActivity_userId_day_key" ON "DailyActivity"("userId", "day");
