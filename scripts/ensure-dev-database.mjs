#!/usr/bin/env node
/**
 * Creates the databases a PostgreSQL server is missing: the development one
 * and the one the integration tests wipe.
 *
 * A PostgreSQL image creates its first database and nothing else, while this
 * project needs two (`track` for the app, `track_test` for the suites). Run it
 * before `prisma migrate deploy`, with the server's maintenance database as
 * the target:
 *
 *   npm run db:ensure-dev
 *
 * `DATABASE_URL` is used (usually `.../track`); the script swaps the path for
 * `/postgres`, the database every PostgreSQL server has, and creates its
 * siblings from there. Missing databases are created, existing ones are left
 * untouched, so it is safe on every start. A server that is not up yet is not
 * an error here: the caller decides what to do.
 */
import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\//.test(url)) {
  console.error("DATABASE_URL doit être une URL PostgreSQL (postgresql://…).");
  process.exit(1);
}

const target = new URL(url);
const wanted = [target.pathname.replace(/^\//, "") || "track", "track_test"];
target.pathname = "/postgres";

// Prisma is the project's PostgreSQL client already (no second driver to
// install); it only needs a URL, which here is the maintenance database.
const prisma = new PrismaClient({ datasourceUrl: target.toString() });
try {
  for (const name of wanted) {
    if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new Error(`Nom de base invalide : ${name}`);
    const found = await prisma.$queryRawUnsafe("SELECT 1 AS one FROM pg_database WHERE datname = $1", name);
    if (found.length > 0) continue;
    // Identifiers cannot be parameterised; the name was checked just above.
    await prisma.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
    console.log(`Base créée : ${name}`);
  }
} catch (error) {
  console.error(
    `Impossible de préparer les bases PostgreSQL (${error instanceof Error ? error.message : error}). ` +
      "Le serveur tourne-t-il sur cette machine ? Voir README, section Base de données.",
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
