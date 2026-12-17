-- AlterTable
ALTER TABLE "McpConnection" ADD COLUMN     "access" TEXT NOT NULL DEFAULT 'STANDARD',
ADD COLUMN     "accessChangedAt" TIMESTAMP(3);
