import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { currentRequestUser } from "@/lib/auth/request-user";
import { safeJsonParse } from "@/lib/utils";

/**
 * The history of what an assistant changed through the MCP endpoint, with the
 * values before and after each change, so its owner can read it and undo it
 * (Agent IA > Historique).
 *
 * A write tool runs inside trackChanges: the rows it may touch are read
 * before and after, and each row that differs leaves one McpChange holding
 * only the columns that changed. Reading through the account keeps a tool
 * from ever recording, or later restoring, another account's row.
 */

export type ChangeModel = "user" | "setting" | "application" | "coverLetter" | "generatedCv" | "jobAnalysis" | "document" | "lead";

export type ChangeTarget = { model: ChangeModel; keyValue: string };

type EncodedValue = string | number | boolean | null | { $date: string } | EncodedValue[] | { [key: string]: EncodedValue };
export type EncodedRow = Record<string, EncodedValue>;

const KEY_FIELD: Record<ChangeModel, string> = {
  user: "id",
  setting: "userId",
  application: "id",
  coverLetter: "applicationId",
  generatedCv: "applicationId",
  jobAnalysis: "applicationId",
  document: "id",
  lead: "id",
};

/** The only account columns an assistant can change, and so the only ones
 * kept: never the sign-in email, the password, the admin flags. */
const USER_COLUMNS = [
  "firstName", "lastName", "phone", "location", "headline", "summary",
  "linkedinUrl", "githubUrl", "portfolioUrl",
  "educationLevel", "fieldOfStudy", "graduationYear", "yearsOfExperience",
  "experiences", "educationHistory", "projects", "skills", "languages",
  "workAuthorization", "availabilityNote", "availabilityStart", "availabilityEnd", "minDurationWeeks", "maxDurationWeeks",
  "coverLetterReference", "coverLetterReferenceDocumentId", "spontaneousMessageReference", "cvTemplateDocumentId",
];

/** The search preferences: never the AI provider, its key or its model. */
const SETTING_COLUMNS = [
  "preferredCountries", "preferredSectors", "searchPeriodStart", "searchPeriodEnd",
  "followUpRuleDays", "staleOpportunityDays", "deadlineWarningDays",
];

/** Columns never kept for the other tables: identity, bookkeeping, and the
 * conversations, which are long and which no tool changes on purpose. */
const ALWAYS_LEFT_OUT = ["id", "userId", "createdAt", "updatedAt"];
const LEFT_OUT: Partial<Record<ChangeModel, string[]>> = {
  application: ["aiChatHistory", "isDemo"],
  coverLetter: ["applicationId", "chatHistory", "revisionHistory"],
  generatedCv: ["applicationId", "chatHistory", "revisionHistory"],
  jobAnalysis: ["applicationId"],
};

function keepColumn(model: ChangeModel, column: string): boolean {
  if (model === "user") return USER_COLUMNS.includes(column);
  if (model === "setting") return SETTING_COLUMNS.includes(column);
  return !ALWAYS_LEFT_OUT.includes(column) && !(LEFT_OUT[model] ?? []).includes(column);
}

function encodeValue(value: unknown): EncodedValue {
  if (value instanceof Date) return { $date: value.toISOString() };
  if (value === undefined) return null;
  return value as EncodedValue;
}

function decodeValue(value: EncodedValue): unknown {
  if (value && typeof value === "object" && !Array.isArray(value) && typeof (value as { $date?: unknown }).$date === "string") {
    return new Date((value as { $date: string }).$date);
  }
  return value;
}

function sameValue(left: EncodedValue | undefined, right: EncodedValue | undefined): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

type ModelDelegate = {
  findFirst(args: { where: Record<string, unknown> }): Promise<Record<string, unknown> | null>;
  updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  deleteMany(args: { where: Record<string, unknown> }): Promise<{ count: number }>;
  create(args: { data: Record<string, unknown> }): Promise<unknown>;
};

function delegate(model: ChangeModel): ModelDelegate {
  return (prisma as unknown as Record<ChangeModel, ModelDelegate>)[model];
}

/** How a row is found inside the account, whatever the id given. */
function ownedWhere(model: ChangeModel, keyValue: string, userId: string): Record<string, unknown> {
  switch (model) {
    case "user":
      return { id: userId };
    case "setting":
      return { userId };
    case "coverLetter":
    case "generatedCv":
    case "jobAnalysis":
      return { applicationId: keyValue, application: { userId } };
    default:
      return { id: keyValue, userId };
  }
}

/** The kept columns of a row, encoded for JSON; null when it does not exist. */
export async function snapshotRow(model: ChangeModel, keyValue: string, userId: string): Promise<EncodedRow | null> {
  const row = await delegate(model).findFirst({ where: ownedWhere(model, keyValue, userId) });
  if (!row) return null;
  const encoded: EncodedRow = {};
  for (const [column, value] of Object.entries(row)) {
    if (keepColumn(model, column)) encoded[column] = encodeValue(value);
  }
  return encoded;
}

export type RowDifference = { fields: string[]; before: EncodedRow | null; after: EncodedRow | null };

/** The columns that differ between two snapshots, or null when nothing did. */
export function diffRows(before: EncodedRow | null, after: EncodedRow | null): RowDifference | null {
  if (!before && !after) return null;
  if (!before) return { fields: Object.keys(after!), before: null, after };
  if (!after) return { fields: Object.keys(before), before, after: null };
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((field) => !sameValue(before[field], after[field]));
  if (!fields.length) return null;
  const pick = (row: EncodedRow) => Object.fromEntries(fields.map((field) => [field, row[field] ?? null])) as EncodedRow;
  return { fields, before: pick(before), after: pick(after) };
}

const USER_FIELD_LABELS: Record<string, string> = {
  coverLetterReference: "Lettre de référence",
  coverLetterReferenceDocumentId: "Lettre de référence",
  spontaneousMessageReference: "Mail spontané modèle",
  cvTemplateDocumentId: "CV Word modèle",
};

async function applicationLabel(applicationId: string): Promise<string> {
  const application = await prisma.application.findUnique({ where: { id: applicationId }, select: { title: true, company: { select: { name: true } } } });
  return application ? `${application.company.name} · ${application.title}` : "Candidature supprimée";
}

/** What the row is, for a person reading the history. */
async function labelFor(model: ChangeModel, keyValue: string, difference: RowDifference): Promise<string> {
  const row = difference.after ?? difference.before ?? {};
  switch (model) {
    case "user": {
      const labels = [...new Set(difference.fields.map((field) => USER_FIELD_LABELS[field] ?? "Profil"))];
      return labels.join(", ");
    }
    case "setting":
      return "Préférences de recherche";
    case "application":
      return await applicationLabel(keyValue);
    case "coverLetter":
      return `Lettre · ${await applicationLabel(keyValue)}`;
    case "generatedCv":
      return `CV · ${await applicationLabel(keyValue)}`;
    case "jobAnalysis":
      return `Compatibilité · ${await applicationLabel(keyValue)}`;
    case "document":
      return `Document ${String(row.name ?? "")}`.trim();
    case "lead":
      return `Piste ${[row.company, row.role].filter(Boolean).join(" · ") || String(row.url ?? "")}`.trim();
  }
}

export type TrackOptions<Result> = {
  /** Rows the tool created, known only from its result (a new lead, a new
   * application): recorded with no "before". */
  created?: (result: Result) => ChangeTarget[];
};

/**
 * Runs a write tool and records every row it changed. The recording never
 * makes the tool fail: a change it could not record is only missing from the
 * history.
 */
export async function trackChanges<Result>(tool: string, targets: ChangeTarget[], run: () => Promise<Result>, options: TrackOptions<Result> = {}): Promise<Result> {
  const { id: userId } = await requireUser();
  const unique = (list: ChangeTarget[]) => [...new Map(list.map((target) => [`${target.model}:${target.keyValue}`, target])).values()];
  const watched = unique(targets);
  const before = await Promise.all(watched.map((target) => snapshotRow(target.model, target.keyValue, userId)));

  const result = await run();

  try {
    const createdTargets = unique(options.created?.(result) ?? []).filter((target) => !watched.some((known) => known.model === target.model && known.keyValue === target.keyValue));
    const all = [...watched, ...createdTargets];
    const beforeAll = [...before, ...createdTargets.map(() => null)];
    const after = await Promise.all(all.map((target) => snapshotRow(target.model, target.keyValue, userId)));
    const connection = currentRequestUser()?.mcpConnection;

    for (const [index, target] of all.entries()) {
      const difference = diffRows(beforeAll[index], after[index]);
      if (!difference) continue;
      await prisma.mcpChange.create({
        data: {
          userId,
          connectionId: connection?.id ?? null,
          connectionName: connection?.name ?? null,
          tool,
          model: target.model,
          keyField: KEY_FIELD[target.model],
          keyValue: target.model === "user" || target.model === "setting" ? userId : target.keyValue,
          label: await labelFor(target.model, target.keyValue, difference),
          fields: JSON.stringify(difference.fields),
          before: difference.before ? JSON.stringify(difference.before) : null,
          after: difference.after ? JSON.stringify(difference.after) : null,
        },
      });
    }
  } catch (error) {
    console.error("[mcp] change history not recorded", error);
  }
  return result;
}

/** The rows an application-level tool may touch: the application and what
 * hangs off it. */
export function applicationTargets(applicationId: string, parts: ChangeModel[] = ["application"]): ChangeTarget[] {
  return parts.map((model) => ({ model, keyValue: applicationId }));
}

export const accountTarget = (model: "user" | "setting"): ChangeTarget => ({ model, keyValue: "account" });

// --- Undo ---------------------------------------------------------------------------

export class ChangeConflictError extends Error {}

type StoredChange = {
  id: string;
  model: string;
  keyValue: string;
  label: string;
  fields: string;
  before: string | null;
  after: string | null;
  connectionName: string | null;
};

function isChangeModel(value: string): value is ChangeModel {
  return value in KEY_FIELD;
}

/** The application a change belongs to, to note the undo on its timeline. */
function applicationOf(model: ChangeModel, keyValue: string, row: EncodedRow | null): string | null {
  if (model === "application" || model === "coverLetter" || model === "generatedCv" || model === "jobAnalysis") return keyValue;
  if (model === "document" && typeof row?.applicationId === "string") return row.applicationId;
  return null;
}

/**
 * Puts the columns of one change back as they were. Unless forced, it refuses
 * when the row changed again since (by the person or by another change), so
 * an undo never erases later work by surprise. Returns the application to
 * note the undo on, if any.
 */
export async function undoChange(change: StoredChange, userId: string, force: boolean): Promise<{ applicationId: string | null }> {
  if (!isChangeModel(change.model)) throw new Error("Modification inconnue.");
  const model = change.model;
  const fields = safeJsonParse<string[]>(change.fields, []).filter((field) => keepColumn(model, field));
  const before = change.before ? safeJsonParse<EncodedRow>(change.before, {}) : null;
  const after = change.after ? safeJsonParse<EncodedRow>(change.after, {}) : null;
  const current = await snapshotRow(model, change.keyValue, userId);
  const where = ownedWhere(model, change.keyValue, userId);

  if (after) {
    if (!current) {
      // A row the assistant created and that is already gone: nothing to undo.
      if (!before) return { applicationId: applicationOf(model, change.keyValue, after) };
      throw new ChangeConflictError(`${change.label} n'existe plus.`);
    }
    const changedSince = fields.filter((field) => !sameValue(current[field], after[field]));
    if (changedSince.length && !force) {
      throw new ChangeConflictError(`${change.label} a été modifié depuis (${changedSince.join(", ")}).`);
    }
  } else if (current && !force) {
    throw new ChangeConflictError(`${change.label} existe de nouveau.`);
  }

  if (before && after) {
    const data = Object.fromEntries(fields.map((field) => [field, decodeValue(before[field] ?? null)]));
    if (fields.length) await delegate(model).updateMany({ where, data });
  } else if (!before) {
    // Created by the assistant: an application goes to the bin, where it
    // stays restorable; anything else is removed.
    if (model === "application") await prisma.application.updateMany({ where: { id: change.keyValue, userId, deletedAt: null }, data: { deletedAt: new Date() } });
    else await delegate(model).deleteMany({ where });
  } else if (!current) {
    // Deleted by the assistant (a document: its file is kept on disk).
    if (model !== "document" && model !== "lead") throw new Error("Cette suppression ne peut pas être annulée.");
    const data = Object.fromEntries(Object.entries(before).filter(([field]) => keepColumn(model, field)).map(([field, value]) => [field, decodeValue(value)]));
    if (model === "document" && typeof data.applicationId === "string") {
      const owned = await prisma.application.findFirst({ where: { id: data.applicationId, userId }, select: { id: true } });
      if (!owned) data.applicationId = null;
    }
    await delegate(model).create({ data: { ...data, id: change.keyValue, userId } });
  }
  return { applicationId: applicationOf(model, change.keyValue, before ?? after) };
}

// --- Reading the history ----------------------------------------------------------------

/** Two changes of the same assistant less than this apart are one session. */
export const SESSION_GAP_MINUTES = 30;
/** How long the history keeps a change. */
export const HISTORY_RETENTION_DAYS = 90;

export type HistoryChange = {
  id: string;
  tool: string;
  model: ChangeModel;
  label: string;
  fields: string[];
  before: EncodedRow | null;
  after: EncodedRow | null;
  createdAt: Date;
  revertedAt: Date | null;
};

export type HistorySession = {
  /** The id of its newest change: changes when the session grows. */
  id: string;
  connectionName: string;
  startedAt: Date;
  endedAt: Date;
  changes: HistoryChange[];
};

type SessionRow = { id: string; connectionName: string | null; connectionId: string | null; createdAt: Date };

/** Groups changes, newest first, into sessions: same connection, no pause
 * longer than SESSION_GAP_MINUTES. */
export function groupIntoSessions<Row extends SessionRow>(rows: Row[]): { connectionName: string; rows: Row[] }[] {
  const sessions: { connectionName: string; key: string; rows: Row[] }[] = [];
  for (const row of rows) {
    const key = row.connectionId ?? row.connectionName ?? "";
    const last = sessions.at(-1);
    const oldest = last?.rows.at(-1);
    if (last && oldest && last.key === key && oldest.createdAt.getTime() - row.createdAt.getTime() <= SESSION_GAP_MINUTES * 60_000) {
      last.rows.push(row);
    } else {
      sessions.push({ connectionName: row.connectionName ?? "L'assistant", key, rows: [row] });
    }
  }
  return sessions.map(({ connectionName, rows: sessionRows }) => ({ connectionName, rows: sessionRows }));
}

/** Columns that hold the id of a shared reference row, shown by its name. */
const REFERENCE_FIELDS: Record<string, "pipelineStage" | "company" | "country" | "city"> = {
  statusId: "pipelineStage",
  companyId: "company",
  countryId: "country",
  cityId: "city",
};

/** The names of the reference rows the stored changes point to, by id.
 * These tables are shared and hold no personal data. */
async function nameReferences(stored: (string | null)[]): Promise<Map<string, string>> {
  const ids: Record<"pipelineStage" | "company" | "country" | "city", Set<string>> = { pipelineStage: new Set(), company: new Set(), country: new Set(), city: new Set() };
  for (const text of stored) {
    if (!text) continue;
    const row = safeJsonParse<EncodedRow>(text, {});
    for (const [field, table] of Object.entries(REFERENCE_FIELDS)) {
      if (typeof row[field] === "string") ids[table].add(row[field] as string);
    }
  }
  const [stages, companies, countries, cities] = await Promise.all([
    ids.pipelineStage.size ? prisma.pipelineStage.findMany({ where: { id: { in: [...ids.pipelineStage] } }, select: { id: true, label: true } }) : [],
    ids.company.size ? prisma.company.findMany({ where: { id: { in: [...ids.company] } }, select: { id: true, name: true } }) : [],
    ids.country.size ? prisma.country.findMany({ where: { id: { in: [...ids.country] } }, select: { id: true, name: true } }) : [],
    ids.city.size ? prisma.city.findMany({ where: { id: { in: [...ids.city] } }, select: { id: true, name: true } }) : [],
  ]);
  return new Map([
    ...stages.map((stage) => [stage.id, stage.label] as const),
    ...[...companies, ...countries, ...cities].map((row) => [row.id, row.name] as const),
  ]);
}

/** The account's recent assistant changes, by session, newest first. Changes
 * past the retention are removed on the way. */
export async function getMcpHistory(limit = 300): Promise<HistorySession[]> {
  const { id: userId } = await requireUser();
  await prisma.mcpChange.deleteMany({ where: { userId, createdAt: { lt: new Date(Date.now() - HISTORY_RETENTION_DAYS * 86_400_000) } } });
  const rows = await prisma.mcpChange.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: limit });
  const named = await nameReferences(rows.map((row) => [row.before, row.after]).flat());
  const readable = (stored: string | null): EncodedRow | null => {
    if (!stored) return null;
    const row = safeJsonParse<EncodedRow>(stored, {});
    for (const field of Object.keys(REFERENCE_FIELDS)) {
      const value = row[field];
      if (typeof value === "string") row[field] = named.get(value) ?? value;
    }
    return row;
  };
  return groupIntoSessions(rows).map((session) => ({
    id: session.rows[0].id,
    connectionName: session.connectionName,
    startedAt: session.rows.at(-1)!.createdAt,
    endedAt: session.rows[0].createdAt,
    changes: session.rows.map((row) => ({
      id: row.id,
      tool: row.tool,
      model: row.model as ChangeModel,
      label: row.label,
      fields: safeJsonParse<string[]>(row.fields, []),
      before: readable(row.before),
      after: readable(row.after),
      createdAt: row.createdAt,
      revertedAt: row.revertedAt,
    })),
  }));
}

/** The leads an ingestion tool reports as created. */
export function createdLeads(results: { status: string; id?: string | null }[]): ChangeTarget[] {
  return results.flatMap((result) => (result.status === "created" && result.id ? [{ model: "lead" as const, keyValue: result.id }] : []));
}
