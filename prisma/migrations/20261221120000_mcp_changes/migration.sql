-- CreateTable
CREATE TABLE "McpChange" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "connectionId" TEXT,
    "connectionName" TEXT,
    "tool" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "keyField" TEXT NOT NULL,
    "keyValue" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "fields" TEXT NOT NULL,
    "before" TEXT,
    "after" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revertedAt" TIMESTAMP(3),

    CONSTRAINT "McpChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "McpChange_userId_createdAt_idx" ON "McpChange"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "McpChange" ADD CONSTRAINT "McpChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
