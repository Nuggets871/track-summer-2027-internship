#!/usr/bin/env node
/**
 * Waits for the PostgreSQL server until it answers, then returns.
 *
 * `make dev` starts the database container just before running the
 * migrations; an image needs a few seconds before it accepts connections, and
 * a migration that fails only because it was early is a confusing way to say
 * "wait a moment". A server that never comes up stops the command instead.
 *
 *   node scripts/wait-for-db.mjs       # DATABASE_URL, at most 60 seconds
 *   node scripts/wait-for-db.mjs 120   # at most 120 seconds
 */
import { PrismaClient } from "@prisma/client";

const seconds = Number(process.argv[2] ?? 60);
const url = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\//.test(url)) {
  console.error("DATABASE_URL doit être une URL PostgreSQL (postgresql://…).");
  process.exit(1);
}

const prisma = new PrismaClient({ datasourceUrl: url });
const deadline = Date.now() + seconds * 1000;
try {
  for (;;) {
    try {
      await prisma.$queryRawUnsafe("SELECT 1");
      break;
    } catch (error) {
      if (Date.now() > deadline) {
        console.error(
          `PostgreSQL ne répond toujours pas après ${seconds} s (${error instanceof Error ? error.message.split("\n")[0] : error}).`,
        );
        process.exit(1);
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
} finally {
  await prisma.$disconnect().catch(() => {});
}
