#!/usr/bin/env node
/**
 * Copies the rows of a SQLite database into the PostgreSQL one.
 *
 * The app used to store everything in one SQLite file (`prisma/dev.db`
 * locally, `/app/data/track-internship.db` on the deployment). The schema
 * moved to PostgreSQL; this is the one-off path for the data, so a move keeps
 * the accounts, applications, letters and settings instead of starting empty.
 *
 *   npm run db:import-sqlite -- ../../old-data/track-internship.db
 *
 * How it stays faithful:
 * - tables, columns and the order that respects foreign keys come from the
 *   generated Prisma client, not from a second list that could drift;
 * - ids are kept as they are (string cuids), and every value is copied as it
 *   is, so the JSON-in-a-string columns stay exactly the same text;
 * - dates arrive as ISO text, which PostgreSQL reads as timestamps;
 * - foreign keys are checked at the end of the transaction, so a parent that
 *   is missing stops the whole import rather than leaving orphans behind;
 * - it refuses a destination that already holds accounts, unless --force.
 *
 * Reading the file needs the `sqlite3` command line, since the schema no
 * longer targets SQLite and Prisma cannot open it any more.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { PrismaClient, Prisma } from "@prisma/client";

const source = process.argv[2];
const force = process.argv.includes("--force");

if (!source) {
  console.error("Usage : npm run db:import-sqlite -- <chemin/vers/la-base.sqlite> [--force]");
  process.exit(1);
}
if (!existsSync(source)) {
  console.error(`Fichier introuvable : ${source}`);
  process.exit(1);
}
const target = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\//.test(target) || /sqlite|^file:/.test(target)) {
  console.error("DATABASE_URL doit pointer vers la base PostgreSQL de destination (pas SQLite).");
  process.exit(1);
}
if (!hasSqliteCli()) {
  console.error("Le binaire `sqlite3` est nécessaire pour lire le fichier (Debian : apt install sqlite3).");
  process.exit(1);
}

function hasSqliteCli() {
  try {
    execFileSync("sqlite3", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** One query against the SQLite file, as JSON rows. */
/** The stages the baseline migration creates by itself. */
const BUILT_IN_PIPELINE_STAGES = new Set([
  "system_pipeline_saved",
  "system_pipeline_preparing",
  "system_pipeline_applied",
  "system_pipeline_interview",
  "system_pipeline_offer",
  "system_pipeline_rejected",
  "system_pipeline_archived",
]);

function sqliteRows(sql) {
  const out = execFileSync("sqlite3", ["-json", source, sql], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return out.trim() ? JSON.parse(out) : [];
}

/**
 * Tables the SQLite era had and the schema has since dropped on purpose
 * (points, badges and streaks, removed by 20261215140000_remove_gamification).
 * Their rows have nowhere to go: they are left behind, said out loud.
 */
const DROPPED_TABLES = new Set(["XpEvent", "BadgeAward", "DailyActivity"]);

/** The columns a SQLite table really has. */
function sqliteColumnNames(table) {
  return new Set(sqliteRows(`SELECT name FROM pragma_table_info('${table}')`).map((row) => row.name));
}

function sqliteTableNames() {
  return sqliteRows(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'`).map(
    (row) => row.name,
  );
}

/**
 * A value as PostgreSQL wants it, for a column Prisma types. Prisma wrote
 * dates into SQLite as milliseconds since the epoch and booleans as 0 / 1;
 * PostgreSQL wants a real timestamp and a real boolean.
 */
function toValue(field, value) {
  if (value === null || value === undefined) return null;
  if (field.type === "DateTime") return new Date(typeof value === "number" ? value : Number(value) || value);
  // SQLite has no boolean type: Prisma stored 0 and 1, and those arrive as
  // numbers here.
  if (field.type === "Boolean") return value === true || value === 1 || value === "1" || value === "true";
  return value;
}

/**
 * Models sorted so a referenced table comes before the tables pointing at it.
 * Self references stay as they are, and facts are inserted before the rows
 * that reference them so PostgreSQL's immediate checks pass.
 */
function insertOrder(models, tableOf) {
  const byName = new Map(models.map((model) => [tableOf(model), model]));
  const order = [];
  const done = new Set();
  // One pass per "layer": every model whose parents are already written is
  // appended, and the pass repeats until nothing is left. A cycle (User
  // pointing at Session while Session points back at User, for deletion)
  // never settles; those tables then keep their declaration order and the
  // foreign key fails loudly instead of the import looping.
  // Prisma lists every relation under both models; only one side carries the
  // foreign key (the other is the back reference). What matters is that the
  // foreign key is declared inside a parent reference, so a model is read as
  // "points at" only through fields that have both relationFromFields filled.
  const pending = [...models];
  while (pending.length > 0) {
    let progressed = false;
    for (let i = 0; i < pending.length; i += 1) {
      const model = pending[i];
      const parents = model.fields
        .filter((field) => field.kind === "object" && field.relationName && field.relationFromFields?.length)
        .map((field) => field.type)
        .filter((type) => type !== tableOf(model) && byName.has(type));
      if (!parents.every((parent) => done.has(parent))) continue;
      done.add(tableOf(model));
      order.push(tableOf(model));
      pending.splice(i, 1);
      progressed = true;
      i -= 1;
    }
    if (progressed) continue;
    // A cycle (User pointing at Session while Session points back at User, for
    // deletion) cannot be ordered; those tables keep their declaration order
    // and PostgreSQL reports the constraint rather than the import looping.
    for (const model of pending) order.push(tableOf(model));
    break;
  }
  return order;
}

async function main() {
  const prisma = new PrismaClient({ datasourceUrl: target });
  // By table name: most models keep their name (`dbName` is null then, in
  // this Prisma version), a few map to another table.
  const tableOf = (model) => model.dbName ?? model.name;
  const models = Object.fromEntries(Prisma.dmmf.datamodel.models.map((model) => [tableOf(model), model]));
  const sqliteTables = new Set(sqliteTableNames().filter((table) => !DROPPED_TABLES.has(table)));
  const dropped = sqliteTableNames().filter((table) => DROPPED_TABLES.has(table));
  if (dropped.length > 0) console.log(`Tables retirées du schéma, laissées de côté : ${dropped.join(", ")}.`);
  const missing = [...sqliteTables].filter((table) => !models[table]);
  if (missing.length > 0) {
    console.error(`Tables SQLite sans équivalent Prisma : ${missing.join(", ")}. Rien n'a été importé.`);
    process.exit(1);
  }

  try {
    const existing = await prisma.user.count();
    if (existing > 0 && !force) {
      console.error(`La base PostgreSQL contient déjà ${existing} compte(s). Relancez avec --force pour importer par-dessus.`);
      process.exit(1);
    }

    // Parents before children, whatever order the schema declares them in:
    // a model is written once every model it points at has been. The list is
    // the schema's own relations, not a second hand-kept order.
    const order = insertOrder(
      Prisma.dmmf.datamodel.models.filter((model) => sqliteTables.has(tableOf(model))),
      tableOf,
    );

    let total = 0;
    await prisma.$transaction(async (tx) => {
      for (const name of order) {
        const model = models[name];
        // Only the columns the file has: a column added after the move to
        // PostgreSQL (all nullable or with a default) keeps its default.
        const present = sqliteColumnNames(name);
        const fields = model.fields.filter(
          (field) => field.kind === "scalar" && !field.relationName && present.has(field.dbName ?? field.name),
        );
        const columns = fields.map((field) => field.dbName ?? field.name);
        const rows = sqliteRows(`SELECT ${columns.map((column) => `"${column}"`).join(", ")} FROM "${name}"`).filter(
          // The baseline migration already creates the required pipeline
          // stages (same ids, same labels); only a stage the file added on its
          // own is new.
          (row) => name !== "PipelineStage" || !BUILT_IN_PIPELINE_STAGES.has(row.id),
        );
        if (rows.length === 0) continue;

        // In chunks so one very large table (daily activity, XP log) does not
        // build a single statement with tens of thousands of parameters.
        const size = Math.max(1, Math.floor(30000 / columns.length));
        for (let start = 0; start < rows.length; start += size) {
          const chunk = rows.slice(start, start + size);
          const placeholders = chunk
            .map((_, row) => `(${columns.map((_, column) => `$${row * columns.length + column + 1}`).join(", ")})`)
            .join(", ");
          const sql = `INSERT INTO "${name}" (${columns.map((column) => `"${column}"`).join(", ")}) VALUES ${placeholders}`;
          await tx.$executeRawUnsafe(
            sql,
            ...chunk.flatMap((record) => fields.map((field) => toValue(field, record[field.dbName ?? field.name]))),
          );
        }
        total += rows.length;
        console.log(`  ${name.padEnd(24)} ${String(rows.length).padStart(6)} ligne(s)`);
      }
    });

    const counts = await prisma.$queryRawUnsafe(`SELECT count(*)::int AS users FROM "User"`);
    console.log(`\n${total} ligne(s) importées. La base PostgreSQL compte ${counts[0].users} compte(s).`);
  } catch (error) {
    console.error(`\nImport annulé, la base PostgreSQL n'a pas été modifiée : ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main();
