-- Account administration.
--
-- suspendedAt: an administrator closed the account; sign-in is refused and
-- its sessions are deleted at the moment it is set.
-- adminDeletedAt: an administrator moved it to the bin. The data stays for
-- 30 days (signing in brings the account back), then it is erased.
--
-- AdminAction is the log of what administrators did, so the admin screen can
-- show its own history. One account may appear on both sides of it.

ALTER TABLE "User" ADD COLUMN "suspendedAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "adminDeletedAt" DATETIME;

CREATE TABLE "AdminAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminId" TEXT NOT NULL,
    "targetUserId" TEXT,
    "targetEmail" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminAction_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AdminAction_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "AdminAction_targetUserId_idx" ON "AdminAction"("targetUserId");
CREATE INDEX "AdminAction_createdAt_idx" ON "AdminAction"("createdAt");
