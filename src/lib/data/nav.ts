import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import type { NavBadges } from "@/lib/nav";

/** The counts the navigation shows: the leads still waiting to be sorted. */
export async function getNavBadges(): Promise<NavBadges> {
  const { id: userId } = await requireUser();
  const leads = await prisma.lead.count({ where: { userId, status: "NEW" } });
  return { "/agent": leads };
}
