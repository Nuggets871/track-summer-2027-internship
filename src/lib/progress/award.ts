import { prisma } from "@/lib/prisma";
import { XP_VALUES, BADGES, type ProgressAction, type BadgeStats } from "@/lib/progress/definitions";

/**
 * Awards progress. Called from server actions only, never from the client.
 *
 * Everything is idempotent where it can be: an optional `key` makes an award
 * happen at most once (e.g. "applied:<applicationId>"), so a retried action or
 * a status moved back and forth cannot farm points.
 */

/** The user's local calendar day, as YYYY-MM-DD. */
export function localDay(date = new Date(), timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function previousDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export type AwardResult = {
  xp: number;
  amount: number;
  newBadges: string[];
  streak: number;
  /** True when this was the first useful action of the day. */
  firstToday: boolean;
};

/**
 * Records one action for a user. Returns what changed, so the UI can show a
 * small confirmation ("+20 XP, série de 4 jours").
 */
export async function awardXp(
  userId: string,
  action: ProgressAction,
  options: { key?: string; day?: string } = {},
): Promise<AwardResult> {
  const amount = XP_VALUES[action];
  const day = options.day ?? localDay();

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { xp: true, currentStreak: true, longestStreak: true, lastActiveDay: true },
  });

  // Idempotency: a keyed award that already happened changes nothing.
  if (options.key) {
    const existing = await prisma.xpEvent.findUnique({ where: { key: options.key }, select: { id: true } });
    if (existing) {
      return { xp: user.xp, amount: 0, newBadges: [], streak: user.currentStreak, firstToday: false };
    }
  }

  const firstToday = user.lastActiveDay !== day;

  // Streak: same day keeps it, the day before extends it, anything older
  // restarts at 1.
  let currentStreak = user.currentStreak;
  if (firstToday) {
    currentStreak = user.lastActiveDay === previousDay(day) ? user.currentStreak + 1 : 1;
  }
  const longestStreak = Math.max(user.longestStreak, currentStreak);
  const xp = user.xp + amount;

  const [, , , updated] = await prisma.$transaction([
    prisma.xpEvent.create({
      data: { userId, action, amount, key: options.key ?? null, day },
    }),
    prisma.dailyActivity.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, xp: amount, actions: 1 },
      update: { xp: { increment: amount }, actions: { increment: 1 } },
    }),
    prisma.user.update({
      where: { id: userId },
      data: {
        xp,
        currentStreak,
        longestStreak,
        ...(firstToday ? { lastActiveDay: day } : {}),
      },
    }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { xp: true, longestStreak: true } }),
  ]);

  const newBadges = await evaluateBadges(userId, {
    totalXp: updated.xp,
    longestStreak: updated.longestStreak,
  });

  return { xp, amount, newBadges, streak: currentStreak, firstToday };
}

/** Checks every badge against the user's real data and awards the new ones. */
async function evaluateBadges(userId: string, partial: Pick<BadgeStats, "totalXp" | "longestStreak">): Promise<string[]> {
  const [applicationsCreated, applicationsSent, documentsGenerated, interviews, offers, owned] = await Promise.all([
    prisma.application.count({ where: { userId, deletedAt: null } }),
    prisma.application.count({ where: { userId, deletedAt: null, appliedAt: { not: null } } }),
    prisma.xpEvent.count({ where: { userId, action: "DOCUMENT_GENERATED" } }),
    prisma.xpEvent.count({ where: { userId, action: "INTERVIEW" } }),
    prisma.xpEvent.count({ where: { userId, action: "OFFER_RECEIVED" } }),
    prisma.badgeAward.findMany({ where: { userId }, select: { badgeKey: true } }),
  ]);

  const stats: BadgeStats = {
    applicationsCreated,
    applicationsSent,
    documentsGenerated,
    interviews,
    offers,
    longestStreak: partial.longestStreak,
    totalXp: partial.totalXp,
  };

  const ownedKeys = new Set(owned.map((row) => row.badgeKey));
  const earned = BADGES.filter((badge) => !ownedKeys.has(badge.key) && badge.check(stats)).map((badge) => badge.key);

  if (earned.length > 0) {
    // createMany with skipDuplicates would record the missing badges in one
    // statement; the list is already filtered by ownedKeys, and a concurrent
    // double award is absorbed by the unique constraint.
    await Promise.all(
      earned.map((badgeKey) =>
        prisma.badgeAward.create({ data: { userId, badgeKey } }).catch(() => null),
      ),
    );
  }
  return earned;
}

/**
 * The XpEvent key for an action tied to one application. Using it everywhere
 * means "applied" is worth points once per application, whatever the path.
 */
export function applicationKey(action: ProgressAction, applicationId: string): string {
  return `${action.toLowerCase()}:${applicationId}`;
}
