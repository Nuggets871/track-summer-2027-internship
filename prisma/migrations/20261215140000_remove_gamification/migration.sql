-- The points, levels, streaks, badges and weekly goal are gone: their
-- tables and columns go with them.
-- DropForeignKey
ALTER TABLE "BadgeAward" DROP CONSTRAINT "BadgeAward_userId_fkey";

-- DropForeignKey
ALTER TABLE "DailyActivity" DROP CONSTRAINT "DailyActivity_userId_fkey";

-- DropForeignKey
ALTER TABLE "XpEvent" DROP CONSTRAINT "XpEvent_userId_fkey";

-- AlterTable
ALTER TABLE "Setting" DROP COLUMN "weeklyGoal";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "currentStreak",
DROP COLUMN "lastActiveDay",
DROP COLUMN "longestStreak",
DROP COLUMN "xp";

-- DropTable
DROP TABLE "BadgeAward";

-- DropTable
DROP TABLE "DailyActivity";

-- DropTable
DROP TABLE "XpEvent";

