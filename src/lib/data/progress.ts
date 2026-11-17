import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { levelFor, BADGES, badgeByKey, type LevelProgress } from "@/lib/progress/definitions";
import { getSettings } from "@/lib/data/settings";
import { localDay } from "@/lib/progress/award";

/**
 * Everything the progress UI needs, in one read. Scoped to the signed-in
 * user like every other data function.
 */

export type ProgressSnapshot = {
  xp: number;
  level: LevelProgress;
  streak: {
    current: number;
    longest: number;
    /** True when the user has already done something useful today. */
    doneToday: boolean;
    /** Every day with at least one useful action, since the account began. */
    activeDays: number;
    /** The last seven days, oldest first, for the streak strip. */
    week: { day: string; active: boolean; isToday: boolean }[];
  };
  weekly: {
    goal: number;
    done: number;
    /** 0 to 1. */
    ratio: number;
  };
  badges: {
    key: string;
    name: string;
    description: string;
    earned: boolean;
    earnedAt: Date | null;
  }[];
  recent: { action: string; amount: number; day: string; createdAt: Date }[];
};

function lastSevenDays(today: string): string[] {
  const days: string[] = [];
  const base = new Date(`${today}T12:00:00Z`);
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(base);
    date.setUTCDate(date.getUTCDate() - i);
    days.push(date.toISOString().slice(0, 10));
  }
  return days;
}

/** Monday of the current week, as YYYY-MM-DD. */
function startOfWeek(today: string): string {
  const date = new Date(`${today}T12:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - weekday);
  return date.toISOString().slice(0, 10);
}

function yesterdayOf(today: string): string {
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export async function getProgress(): Promise<ProgressSnapshot> {
  const [{ id: userId }, settings] = await Promise.all([requireUser(), getSettings()]);
  const today = localDay();
  const [user, awards, weekActivity, applicationsSentThisWeek, recent, activeDayCount] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { xp: true, currentStreak: true, longestStreak: true, lastActiveDay: true },
    }),
    prisma.badgeAward.findMany({ where: { userId }, select: { badgeKey: true, createdAt: true } }),
    prisma.dailyActivity.findMany({
      where: { userId, day: { gte: lastSevenDays(today)[0] } },
      select: { day: true },
    }),
    prisma.application.count({
      where: { userId, deletedAt: null, appliedAt: { gte: new Date(`${startOfWeek(today)}T00:00:00.000Z`) } },
    }),
    prisma.xpEvent.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { action: true, amount: true, day: true, createdAt: true },
    }),
    prisma.dailyActivity.count({ where: { userId } }),
  ]);

  const activeDays = new Set(weekActivity.map((row) => row.day));
  // A streak is only alive if the last useful action was today or yesterday;
  // otherwise it is shown as 0 rather than as a number the calendar contradicts.
  const streakAlive = user.lastActiveDay === today || user.lastActiveDay === yesterdayOf(today);
  const currentStreak = streakAlive ? user.currentStreak : 0;
  const earnedByKey = new Map(awards.map((row) => [row.badgeKey, row.createdAt]));

  return {
    xp: user.xp,
    level: levelFor(user.xp),
    streak: {
      current: currentStreak,
      longest: user.longestStreak,
      doneToday: user.lastActiveDay === today,
      activeDays: activeDayCount,
      week: lastSevenDays(today).map((day) => ({ day, active: activeDays.has(day), isToday: day === today })),
    },
    weekly: {
      goal: settings.weeklyGoal,
      done: applicationsSentThisWeek,
      ratio: settings.weeklyGoal > 0 ? Math.min(1, applicationsSentThisWeek / settings.weeklyGoal) : 0,
    },
    badges: BADGES.map((badge) => ({
      key: badge.key,
      name: badge.name,
      description: badge.description,
      earned: earnedByKey.has(badge.key),
      earnedAt: earnedByKey.get(badge.key) ?? null,
    })),
    recent,
  };
}

/** A short label for the activity feed. */
export function activityLabel(action: string): string {
  const labels: Record<string, string> = {
    OFFER_ADDED: "Offre ajoutée",
    APPLIED: "Candidature envoyée",
    FOLLOW_UP: "Relance",
    DOCUMENT_GENERATED: "Document généré",
    INTERVIEW: "Entretien",
    OFFER_RECEIVED: "Offre reçue",
    PROFILE_COMPLETED: "Profil complété",
  };
  return labels[action] ?? action;
}

export { badgeByKey };
