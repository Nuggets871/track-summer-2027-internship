// Runs before each integration test file is imported (see vitest.config.mts
// `setupFiles`). It must not import anything that would itself pull in
// `@/lib/prisma` before DATABASE_URL is set, otherwise the PrismaClient
// singleton would bind to the development database instead.
//
// Integration tests run against a PostgreSQL database of their own, migrated
// by the same `prisma migrate deploy` a deployment uses (see the `test`
// script), so what passes here is what the real schema accepts. Without
// TEST_DATABASE_URL they fall back on the local development one, which the
// migrations keep at the same shape.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "postgresql://track:track@127.0.0.1:5438/track_test?schema=public";
