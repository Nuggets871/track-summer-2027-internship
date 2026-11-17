import { prisma } from "@/lib/prisma";
import { getActiveProfileId } from "@/lib/data/active-profile";

export type McpActivityRow = {
  id: string;
  tool: string;
  created: number;
  skipped: number;
  rejected: number;
  listed: number | null;
  createdAt: Date;
};

export type McpSummary = {
  lastActivity: McpActivityRow | null;
  lastIngest: McpActivityRow | null;
  totalCreated: number;
  totalSkipped: number;
  totalRejected: number;
  pending: number;
  recent: McpActivityRow[];
};

/** Read-only roll-up of what ChatGPT did through the MCP server, for the
 * Pistes page's monitoring panel. */
export async function getMcpSummary(): Promise<McpSummary> {
  const profileId = await getActiveProfileId();
  const [lastActivity, lastIngest, totals, pending, recent] = await Promise.all([
    prisma.mcpActivity.findFirst({ where: { profileId }, orderBy: { createdAt: "desc" } }),
    prisma.mcpActivity.findFirst({ where: { profileId, tool: "addInternships" }, orderBy: { createdAt: "desc" } }),
    prisma.mcpActivity.aggregate({
      where: { profileId, tool: "addInternships" },
      _sum: { created: true, skipped: true, rejected: true },
    }),
    prisma.lead.count({ where: { profileId, status: "NEW" } }),
    prisma.mcpActivity.findMany({ where: { profileId }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);

  return {
    lastActivity,
    lastIngest,
    totalCreated: totals._sum.created ?? 0,
    totalSkipped: totals._sum.skipped ?? 0,
    totalRejected: totals._sum.rejected ?? 0,
    pending,
    recent,
  };
}
