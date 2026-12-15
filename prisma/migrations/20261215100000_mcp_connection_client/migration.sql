-- Remember which assistant each connection was made for, to show its own
-- setup steps when its key is renewed.
ALTER TABLE "McpConnection" ADD COLUMN "client" TEXT NOT NULL DEFAULT 'other';
