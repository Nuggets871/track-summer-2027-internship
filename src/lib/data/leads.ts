import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";

/** Published offers staged by the MCP "addInternships" tool. */
export async function getAdvertisedLeads() {
  const { id: userId } = await requireUser();
  return prisma.lead.findMany({
    where: { userId, status: "NEW", kind: "ADVERTISED" },
    orderBy: { createdAt: "desc" },
  });
}

/** Spontaneous targets staged by the MCP "addSpontaneousTargets" tool. */
export async function getSpontaneousLeads() {
  const { id: userId } = await requireUser();
  return prisma.lead.findMany({
    where: { userId, status: "NEW", kind: "SPONTANEOUS" },
    orderBy: { createdAt: "desc" },
  });
}
