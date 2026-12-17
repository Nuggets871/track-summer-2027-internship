"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserForAction } from "@/lib/auth/dal";
import { hashMcpKey, MAX_CONNECTION_NAME, MAX_CONNECTIONS, MCP_ACCESS_LEVELS, MCP_CLIENTS, newMcpKey, readMcpAccess, type McpAccess, type McpClient } from "@/lib/mcp/connections";

/** A connection with its key, shown this once, and the address to paste. */
export type CreatedMcpConnection = { id: string; name: string; client: McpClient; access: McpAccess; key: string; endpoint: string };

type Result = { ok: true; connection: CreatedMcpConnection } | { ok: false; error: string };

/**
 * The address of the MCP endpoint as the person reaches the app: APP_URL in
 * production, else the host the browser used (a dev server behind a proxy).
 */
async function mcpEndpoint(): Promise<string> {
  const configured = process.env.APP_URL?.trim();
  if (configured) return new URL("/mcp", configured).toString();
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}/mcp`;
}

/** "ChatGPT", then "ChatGPT 2" for a second one: two rows never read alike. */
function distinctName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name;
  for (let index = 2; ; index += 1) {
    const candidate = `${name} ${index}`.slice(0, MAX_CONNECTION_NAME);
    if (!taken.includes(candidate)) return candidate;
  }
}

function newKeyFields() {
  const key = newMcpKey();
  return { key, data: { tokenHash: hashMcpKey(key), tokenHint: key.slice(-4) } };
}

/** Agent IA > Connexions: connects one more assistant to the account. The
 * refusals are returned, not thrown, since production hides thrown messages. */
export async function createMcpConnection(rawName: string, rawClient: string, rawAccess: string = "STANDARD"): Promise<Result> {
  const parsedName = z.string().trim().min(1).max(MAX_CONNECTION_NAME).safeParse(rawName);
  if (!parsedName.success) return { ok: false, error: `Donne un nom de 1 à ${MAX_CONNECTION_NAME} caractères à cette connexion.` };
  const client = z.enum(MCP_CLIENTS).catch("other").parse(rawClient);
  // Anything but an explicit FULL is the standard access.
  const access = readMcpAccess(rawAccess);
  const { id: userId } = await requireUserForAction();
  const existing = await prisma.mcpConnection.findMany({ where: { userId }, select: { name: true } });
  if (existing.length >= MAX_CONNECTIONS) {
    return { ok: false, error: `Tu as déjà ${MAX_CONNECTIONS} connexions : déconnecte celles qui ne servent plus.` };
  }
  const name = distinctName(parsedName.data, existing.map((connection) => connection.name));
  const { key, data } = newKeyFields();
  const connection = await prisma.mcpConnection.create({
    data: { userId, name, client, access, accessChangedAt: access === "FULL" ? new Date() : null, ...data },
    select: { id: true, name: true },
  });
  revalidatePath("/agent");
  return { ok: true, connection: { ...connection, client, access, key, endpoint: await mcpEndpoint() } };
}

/**
 * A fresh key for a connection, for a key that was lost or never pasted: the
 * old one stops working at once, the name and the history stay.
 */
export async function renewMcpConnection(id: string): Promise<Result> {
  const { id: userId } = await requireUserForAction();
  const found = await prisma.mcpConnection.findFirst({ where: { id: z.string().parse(id), userId }, select: { id: true, name: true, client: true, access: true } });
  if (!found) return { ok: false, error: "Cette connexion n'existe plus." };
  const { key, data } = newKeyFields();
  await prisma.mcpConnection.update({ where: { id: found.id }, data: { ...data, lastUsedAt: null } });
  revalidatePath("/agent");
  const client = z.enum(MCP_CLIENTS).catch("other").parse(found.client);
  return { ok: true, connection: { id: found.id, name: found.name, client, access: readMcpAccess(found.access), key, endpoint: await mcpEndpoint() } };
}

/** Whether the assistant has called yet: the setup window waits on it to
 * say the connection works. */
export async function mcpConnectionLastUse(id: string): Promise<Date | null> {
  const { id: userId } = await requireUserForAction();
  const found = await prisma.mcpConnection.findFirst({ where: { id: z.string().parse(id), userId }, select: { lastUsedAt: true } });
  return found?.lastUsedAt ?? null;
}

/**
 * Raises a connection to full access or brings it back to standard. Only the
 * signed-in owner can, from the app: no MCP tool reaches this, so an
 * assistant never widens its own access. The next call of the assistant
 * already sees the new list of tools.
 */
export async function setMcpConnectionAccess(id: string, rawAccess: string): Promise<{ ok: true; access: McpAccess } | { ok: false; error: string }> {
  const access = z.enum(MCP_ACCESS_LEVELS).safeParse(rawAccess);
  if (!access.success) return { ok: false, error: "Niveau d'accès inconnu." };
  const { id: userId } = await requireUserForAction();
  const updated = await prisma.mcpConnection.updateMany({
    where: { id: z.string().parse(id), userId },
    data: { access: access.data, accessChangedAt: new Date() },
  });
  if (updated.count === 0) return { ok: false, error: "Cette connexion n'existe plus." };
  revalidatePath("/agent");
  return { ok: true, access: access.data };
}

/** Cuts one assistant off at once: its key opens nothing any more. */
export async function revokeMcpConnection(id: string): Promise<void> {
  const { id: userId } = await requireUserForAction();
  await prisma.mcpConnection.deleteMany({ where: { id: z.string().parse(id), userId } });
  revalidatePath("/agent");
}
