import { prisma } from "@/lib/prisma";
import { getActiveProfileId } from "@/lib/data/active-profile";

/** Published offers staged by the MCP "addInternships" tool. */
export async function getAdvertisedLeads() {
  const profileId = await getActiveProfileId();
  return prisma.lead.findMany({
    where: { profileId, status: "NEW", kind: "ADVERTISED" },
    orderBy: { createdAt: "desc" },
  });
}

/** Spontaneous targets staged by the MCP "addSpontaneousTargets" tool. */
export async function getSpontaneousLeads() {
  const profileId = await getActiveProfileId();
  return prisma.lead.findMany({
    where: { profileId, status: "NEW", kind: "SPONTANEOUS" },
    orderBy: { createdAt: "desc" },
  });
}
