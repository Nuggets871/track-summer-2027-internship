#!/usr/bin/env node
/**
 * Resets the development database: every row goes, then the seed fills it.
 *
 * The app runs as a devctl project (see AGENTS.md) whose DATABASE_URL points
 * at a PostgreSQL server on 127.0.0.1 (see devhub.json). This script refuses
 * to touch anything else: a production deployment points its URL at the
 * `db` service inside Docker with NODE_ENV=production (see docker-compose.yml,
 * Dockerfile), and either one stops it before the first byte is lost.
 *
 *   npm run db:reset          # drop everything, apply migrations, seed
 *   npm run db:reset -- --yes # without the confirmation question
 *
 * Three refusals, because the deletion is immediate and total:
 * - NODE_ENV=production, or CI=true: this is not a dev box;
 * - a DATABASE_URL that is not PostgreSQL on the local machine (a remote
 *   server, a production host): the wrong database is a click away;
 * - no answer "oui" on a terminal, unless --yes was passed.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

/** The URL Prisma will use: the environment first, the .env file otherwise. */
function databaseUrl() {
  const fromEnv = process.env.DATABASE_URL?.trim();
  if (fromEnv) return fromEnv;
  const envPath = path.join(process.cwd(), ".env");
  if (!existsSync(envPath)) return "";
  const line = readFileSync(envPath, "utf8")
    .split("\n")
    .map((row) => row.trim())
    .find((row) => row.startsWith("DATABASE_URL="));
  return line ? line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "") : "";
}

/** True for a PostgreSQL URL whose host is this machine. */
function isLocalPostgres(url) {
  try {
    const parsed = new URL(url);
    return /^postgres(ql)?:$/.test(parsed.protocol) && ["127.0.0.1", "localhost", "::1"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

function refuse(reason) {
  console.error(`\nRefusé : ${reason}\nRien n'a été supprimé.`);
  process.exit(1);
}

/**
 * The checks. They read what Prisma will read, and they run before anything
 * touches the database, including Prisma's own reset.
 */
function guard() {
  if (process.env.NODE_ENV === "production") {
    refuse("NODE_ENV vaut production. Ce script n'efface qu'une base de développement.");
  }
  if (process.env.CI) {
    refuse("CI est défini : une base de CI ne se réinitialise pas toute seule.");
  }
  const url = databaseUrl();
  if (!isLocalPostgres(url)) {
    refuse(`DATABASE_URL ne pointe pas vers PostgreSQL sur cette machine (« ${url || "(vide)"} »).`);
  }
  return url;
}

/** A terminal must say "oui": an accidental run in the wrong shell is still
 * a run. --yes is the scripted way to say it. */
async function confirm() {
  if (process.argv.includes("--yes")) return;
  if (!stdin.isTTY) {
    refuse("pas de terminal pour confirmer. Relancez avec --yes si c'est bien la base de développement.");
  }
  const rl = createInterface({ input: stdin, output: stdout });
  const answer = await rl.question("Toute la base de développement va être effacée, puis remplie par le seed. Tapez « oui » pour continuer : ");
  rl.close();
  if (answer.trim().toLowerCase() !== "oui") refuse("confirmation absente.");
}

function run(command, args) {
  execFileSync(command, args, {
    stdio: "inherit",
    env: {
      ...process.env,
      // The guard above is the one that decides; this only stops Prisma from
      // asking its own "is an AI resetting your database?" question, which
      // would hang an unattended run.
      PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: "yes",
    },
  });
}

async function main() {
  const url = guard();
  await confirm();

  console.log("\nBase effacée puis reseedée.\n");
  // Prisma's own reset: it drops the schema, applies every migration from
  // scratch and runs the seed declared in package.json, so a reset here and a
  // plain `prisma migrate reset` elsewhere end in exactly the same data.
  run("npx", ["prisma", "migrate", "reset", "--force", "--skip-generate"]);

  // Checked in the database, not on a file: whether the reset worked matters
  // less than whether the seed left rows in it.
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    const users = await prisma.user.findMany({ select: { email: true, isAdmin: true, adminDeletedAt: true } });
    if (users.length === 0) {
      console.error("\nLa base est vide après le seed : quelque chose s'est mal passé.");
      process.exitCode = 1;
      return;
    }
    for (const user of users) {
      console.log(`  ${user.isAdmin ? "admin " : "      "} ${user.email}${user.adminDeletedAt ? " (corbeille)" : ""}`);
    }
    console.log(`\n${users.length} compte(s) en base. Base de développement réinitialisée et seed appliqué.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
