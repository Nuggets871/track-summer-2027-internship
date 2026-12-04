import { execFileSync } from "node:child_process";

/**
 * A PostgreSQL database of its own for the integration suites.
 *
 * They used to create and delete a throwaway SQLite file; the schema is
 * PostgreSQL now, so the same idea needs a real server. `TEST_DATABASE_URL`
 * names a database this process may wipe (a local container, a CI service);
 * without it the suites follow `DATABASE_URL`, which is what the local
 * development database is.
 *
 * `resetTestDatabase()` drops every table and applies the checked-in
 * migrations through Prisma itself, so a suite runs against exactly the SQL
 * that ships, and each suite starts from an empty database even though they
 * share the same server.
 */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url || !/^postgres(ql)?:\/\//.test(url)) {
    throw new Error(
      "Integration tests need a PostgreSQL URL: set TEST_DATABASE_URL (or DATABASE_URL) to a database they may wipe.",
    );
  }
  return url;
}

export function resetTestDatabase() {
  testDatabaseUrl();
  // DROP SCHEMA empties the database whatever state a previous run left it
  // in: a half-migrated schema, rows from a failed test, two suites sharing
  // the same server.
  run("npx", ["prisma", "db", "execute", "--stdin", "--schema", "prisma/schema.prisma"], "DROP SCHEMA IF EXISTS public CASCADE;\nCREATE SCHEMA public;");
  run("npx", ["prisma", "migrate", "deploy"]);
}

function run(command: string, args: string[], input?: string) {
  execFileSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    input,
    stdio: input ? ["pipe", "pipe", "pipe"] : ["pipe", "pipe", "pipe"],
  });
}
