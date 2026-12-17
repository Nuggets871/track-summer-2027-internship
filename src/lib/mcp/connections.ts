import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

/**
 * The assistants an account connects to its MCP endpoint.
 *
 * Each connection has its own key, made here and shown to the person once:
 * the database keeps its SHA-256 only, so a copy of the database opens no
 * account, and a key that leaked is revoked on its own without touching the
 * others. A call finds its connection, and so its account, by that hash.
 */

/** "stc_" then 32 random bytes: long enough to be guessed by nobody. */
const KEY_PREFIX = "stc_";

export const MAX_CONNECTIONS = 10;

/** The assistants the setup steps are written for. */
export const MCP_CLIENTS = ["chatgpt", "claude", "code", "other"] as const;
export type McpClient = (typeof MCP_CLIENTS)[number];
export const MAX_CONNECTION_NAME = 40;

/**
 * What a connection may do. STANDARD is the default and what every older
 * connection keeps: find offers, read, move a status, prepare documents with
 * the app's AI. FULL adds the editing tools (profile, applications,
 * documents, compatibility) so the assistant can run the search with its own
 * AI. Only the owner grants it, from the app, never through the MCP server.
 */
export const MCP_ACCESS_LEVELS = ["STANDARD", "FULL"] as const;
export type McpAccess = (typeof MCP_ACCESS_LEVELS)[number];

export function readMcpAccess(value: string | null | undefined): McpAccess {
  return value === "FULL" ? "FULL" : "STANDARD";
}

export function hashMcpKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function newMcpKey(): string {
  return `${KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
}

/** Only a key of ours is looked up: anything else is refused without a query. */
export function looksLikeMcpKey(value: string | null | undefined): value is string {
  return typeof value === "string" && value.startsWith(KEY_PREFIX) && value.length >= KEY_PREFIX.length + 40 && value.length <= 120;
}

export type ResolvedConnection = {
  connection: { id: string; name: string; access: McpAccess };
  account: { id: string; email: string };
};

/**
 * The connection a key opens, or null. Its last use is noted, at most once a
 * minute, so the settings page can say which assistant is still in use.
 */
export async function resolveMcpConnection(key: string): Promise<ResolvedConnection | null> {
  if (!looksLikeMcpKey(key)) return null;
  const found = await prisma.mcpConnection.findUnique({
    where: { tokenHash: hashMcpKey(key) },
    select: { id: true, name: true, access: true, lastUsedAt: true, user: { select: { id: true, email: true, suspendedAt: true, adminDeletedAt: true } } },
  });
  // A suspended or binned account answers to none of its keys.
  if (!found || found.user.suspendedAt || found.user.adminDeletedAt) return null;
  if (!found.lastUsedAt || Date.now() - found.lastUsedAt.getTime() > 60_000) {
    await prisma.mcpConnection.update({ where: { id: found.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
  }
  return { connection: { id: found.id, name: found.name, access: readMcpAccess(found.access) }, account: { id: found.user.id, email: found.user.email } };
}
