import { prisma } from "@/lib/prisma";

/**
 * The candidate profile the whole app is working in.
 *
 * It lives in the Setting singleton rather than a cookie so that every server
 * component, server action and the MCP route resolve the same workspace — the
 * MCP endpoint has no browser request to read a cookie from.
 */
export const DEFAULT_PROFILE_NAME = "Mon profil";

/** Empty JSON collections a brand-new profile starts with. */
export const EMPTY_PROFILE_COLLECTIONS = {
  skills: "[]",
  languages: "[]",
  experiences: "[]",
  educationHistory: "[]",
  projects: "[]",
} as const;

export async function setActiveProfileId(profileId: string): Promise<void> {
  await prisma.setting.upsert({
    where: { id: "singleton" },
    update: { activeProfileId: profileId },
    create: { id: "singleton", activeProfileId: profileId },
  });
}

/**
 * Resolves the active profile id, healing stale state along the way:
 * - a missing Setting row, or one pointing at a deleted profile, falls back to
 *   the oldest profile;
 * - a database with no profile at all gets a default one.
 *
 * Profiles are never deleted without leaving at least one, so the create path
 * only matters for a truly empty database.
 */
export async function getActiveProfileId(): Promise<string> {
  const setting = await prisma.setting.findUnique({
    where: { id: "singleton" },
    select: { activeProfileId: true },
  });

  if (setting?.activeProfileId) {
    const current = await prisma.profile.findUnique({
      where: { id: setting.activeProfileId },
      select: { id: true },
    });
    if (current) return current.id;
  }

  const first = await prisma.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (first) {
    await setActiveProfileId(first.id);
    return first.id;
  }

  // Deterministic id so two concurrent first requests cannot create two
  // default workspaces: the second upsert simply finds the first one.
  const created = await prisma.profile.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", name: DEFAULT_PROFILE_NAME, ...EMPTY_PROFILE_COLLECTIONS },
    select: { id: true },
  });
  await setActiveProfileId(created.id);
  return created.id;
}
