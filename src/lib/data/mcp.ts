import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { MCP_CLIENTS, readMcpAccess, type McpAccess, type McpClient } from "@/lib/mcp/connections";

export type McpActivityRow = {
  id: string;
  tool: string;
  created: number;
  skipped: number;
  rejected: number;
  listed: number | null;
  /** The account's connection that made the call, null for the legacy server token. */
  connectionName: string | null;
  createdAt: Date;
};

/** One assistant connected to the account, as Agent IA > Connexions lists it. */
export type McpConnectionRow = {
  id: string;
  name: string;
  client: McpClient;
  access: McpAccess;
  accessChangedAt: Date | null;
  /** Leads this assistant brought in, sorted or not. */
  leads: number;
  tokenHint: string;
  createdAt: Date;
  lastUsedAt: Date | null;
};

export type McpSummary = {
  lastActivity: McpActivityRow | null;
  lastIngest: McpActivityRow | null;
  totalCreated: number;
  totalSkipped: number;
  totalRejected: number;
  pending: number;
  recent: McpActivityRow[];
  /** How many assistants the account has connected. */
  connections: number;
  /** The connection that called last, a tool or only the handshake. */
  lastCall: { name: string; at: Date } | null;
};

/** The account's connections, most recently created first. */
export async function getMcpConnections(): Promise<McpConnectionRow[]> {
  const { id: userId } = await requireUser();
  const connections = await prisma.mcpConnection.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, client: true, access: true, accessChangedAt: true, tokenHint: true, createdAt: true, lastUsedAt: true },
  });
  if (connections.length === 0) return [];
  // A lead carries the name of the connection that brought it as its source.
  const bySource = await prisma.lead.groupBy({
    by: ["source"],
    where: { userId, source: { in: connections.map((connection) => connection.name) } },
    _count: { _all: true },
  });
  const leads = new Map(bySource.map((group) => [group.source, group._count._all]));
  return connections.map((connection) => ({
    ...connection,
    access: readMcpAccess(connection.access),
    client: (MCP_CLIENTS as readonly string[]).includes(connection.client) ? (connection.client as McpClient) : "other",
    leads: leads.get(connection.name) ?? 0,
  }));
}

/** Read-only roll-up of what the connected assistants did through the MCP server, for the
 * Pistes page's monitoring panel. */
export async function getMcpSummary(): Promise<McpSummary> {
  const { id: userId } = await requireUser();
  const [lastActivity, lastIngest, totals, pending, recent, connections, lastCalled] = await Promise.all([
    prisma.mcpActivity.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } }),
    prisma.mcpActivity.findFirst({ where: { userId, tool: "addInternships" }, orderBy: { createdAt: "desc" } }),
    prisma.mcpActivity.aggregate({
      where: { userId, tool: "addInternships" },
      _sum: { created: true, skipped: true, rejected: true },
    }),
    prisma.lead.count({ where: { userId, status: "NEW" } }),
    prisma.mcpActivity.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.mcpConnection.count({ where: { userId } }),
    prisma.mcpConnection.findFirst({ where: { userId, lastUsedAt: { not: null } }, orderBy: { lastUsedAt: "desc" }, select: { name: true, lastUsedAt: true } }),
  ]);

  return {
    lastActivity,
    lastIngest,
    totalCreated: totals._sum.created ?? 0,
    totalSkipped: totals._sum.skipped ?? 0,
    totalRejected: totals._sum.rejected ?? 0,
    pending,
    recent,
    connections,
    lastCall: lastCalled?.lastUsedAt ? { name: lastCalled.name, at: lastCalled.lastUsedAt } : null,
  };
}
