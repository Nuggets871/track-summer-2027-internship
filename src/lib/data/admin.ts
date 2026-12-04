import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/dal";

/**
 * What the admin screen reads.
 *
 * The screen is about running the service, not reading people's search: an
 * account is described by its activity (counts, dates, state), and none of
 * its personal content (CV text, notes, letters, documents) is ever selected
 * here. The one exception is the number of documents stored, which is a
 * storage fact rather than a piece of the person's candidacy.
 *
 * Every query below runs behind requireAdmin(), and the page that renders the
 * result does too: the data layer is not the guard, it is the reader.
 */

export const ADMIN_BIN_DAYS = 30;

export type AdminAccountState = "active" | "suspended" | "bin";

export type AdminAccount = {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  /** Last sign-in or any authenticated request, whichever is more recent. */
  lastSeenAt: Date | null;
  state: AdminAccountState;
  /** When a bin account will be erased for good. */
  purgeAt: Date | null;
  counts: {
    applications: number;
    documents: number;
    leads: number;
    activeSessions: number;
  };
  xp: number;
  lastActivityAt: Date | null;
};

export type AdminActionEntry = {
  id: string;
  action: string;
  targetEmail: string;
  detail: string | null;
  createdAt: Date;
  adminEmail: string;
  /** The account the action was taken on, while it still exists: a purged
   * account keeps only its address in the journal. */
  targetId: string | null;
};

/**
 * The journal says what happened in words, in the app's own vocabulary.
 *
 * The row stores a short code (SUSPEND, BIN, PROMOTE...) so the log stays
 * stable whatever the wording becomes; the screen reads this table, and an
 * unknown code falls back to itself rather than to an empty cell.
 */
export const ADMIN_ACTION_LABELS: Record<string, string> = {
  SUSPEND: "Compte suspendu",
  RESUME: "Suspension levée",
  BIN: "Mis dans la corbeille",
  RESTORE: "Restauré depuis la corbeille",
  PURGE: "Effacé définitivement",
  PROMOTE: "Promu administrateur",
  DEMOTE: "Retiré des administrateurs",
  RENAME: "Compte modifié",
  EMAIL_VERIFIED: "Adresse vérifiée",
  SESSIONS_CLOSED: "Sessions fermées",
  PASSWORD_RESET: "Mot de passe réinitialisé",
};

/** The journal's detail, as a sentence when the row holds identifiers: a
 * renamed account is stored as "old@example.com -> new@example.com". */
export function actionDetail(action: string, detail: string | null): string | null {
  if (!detail) return null;
  if (action === "RENAME" && detail.includes(" -> ")) return `Ancienne adresse : ${detail.replace(" -> ", " → ")}`;
  return detail;
}


export type AdminOverview = {
  counts: {
    accounts: number;
    admins: number;
    suspended: number;
    inBin: number;
    activeSessions: number;
    /** Accounts that signed in in the last 7 days. */
    signedInThisWeek: number;
  };
  accounts: AdminAccount[];
  /** Admins never see their own account in the bin or the suspend buttons. */
  recentActions: AdminActionEntry[];
  /** Week-by-week usage, and how many open accounts have gone quiet. */
  signals: AdminSignals;
  /** The moment the reading was taken, so the page counts the same way. */
  readAt: Date;
  /** Bin accounts past their 30 days, erased by the nightly sweep (or on the
   * next visit to the page); listed so the admin knows what is about to go. */
  expiredBinIds: string[];
};

function stateOf(row: { suspendedAt: Date | null; adminDeletedAt: Date | null }): AdminAccountState {
  if (row.adminDeletedAt) return "bin";
  if (row.suspendedAt) return "suspended";
  return "active";
}

/** An account that has not been seen for this long is worth a look. */
export const INACTIVE_AFTER_DAYS = 30;

export type AdminSignals = {
  /** One entry per ISO week, oldest first, for the last 8 weeks. */
  weeks: { label: string; accounts: number; applications: number }[];
  inactive: number;
};

/** Monday of the week a date falls in, as a stable key. */
function weekStart(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const offset = (day.getDay() + 6) % 7; // Monday is 0
  day.setDate(day.getDate() - offset);
  return day;
}

function weekLabel(start: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" }).format(start);
}

/**
 * How the service is used, week by week.
 *
 * Counts new accounts and new applications for the last 8 weeks. Reading the
 * candidates' applications here is aggregate only: a date and a count, never
 * which company or which person, so the admin screen still says nothing about
 * anyone's search.
 */
async function getAdminSignals(accounts: AdminAccount[]): Promise<AdminSignals> {
  const thisWeek = weekStart(new Date());
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - (7 - index) * 7);
    return { start, label: weekLabel(start), accounts: 0, applications: 0 };
  });
  const from = weeks[0].start;

  const [created, applied] = await Promise.all([
    prisma.user.groupBy({ by: ["createdAt"], where: { createdAt: { gte: from } }, _count: { _all: true } }),
    prisma.application.groupBy({ by: ["createdAt"], where: { createdAt: { gte: from } }, _count: { _all: true } }),
  ]);

  const bucket = (date: Date) => weeks.find((week) => {
    const end = new Date(week.start);
    end.setDate(end.getDate() + 7);
    return date >= week.start && date < end;
  });

  for (const row of created) {
    const week = bucket(row.createdAt);
    if (week) week.accounts += row._count._all;
  }
  for (const row of applied) {
    const week = bucket(row.createdAt);
    if (week) week.applications += row._count._all;
  }

  const inactiveCutoff = Date.now() - INACTIVE_AFTER_DAYS * 24 * 60 * 60 * 1000;
  const inactive = accounts.filter((a) => a.state === "active" && (!a.lastSeenAt || a.lastSeenAt.getTime() < inactiveCutoff)).length;

  return { weeks: weeks.map(({ label, accounts: n, applications: a }) => ({ label, accounts: n, applications: a })), inactive };
}

/** Every account, described by its activity. Ordered as a running service
 * reads best: people in the bin first (they need a decision), then admins,
 * then by last seen. The sort is done in the page's memory, not in SQL,
 * because the last-seen date is derived from two tables. */
export async function getAdminOverview(): Promise<AdminOverview> {
  await requireAdmin();

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [users, lastSessions, lastActivities, sessionsPerUser, actionLog] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        isAdmin: true,
        emailVerifiedAt: true,
        createdAt: true,
        suspendedAt: true,
        adminDeletedAt: true,
        xp: true,
        _count: { select: { applications: true, documents: true, leads: true } },
      },
    }),
    // One row per user: the most recent session that is still open, which
    // stands in for "the last time we saw them".
    prisma.session.groupBy({ by: ["userId"], _max: { lastSeenAt: true } }),
    prisma.mcpActivity.groupBy({ by: ["userId"], _max: { createdAt: true } }),
    prisma.session.groupBy({
      by: ["userId"],
      where: { expiresAt: { gt: new Date() } },
      _count: { _all: true },
    }),
    prisma.adminAction.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, action: true, targetUserId: true, targetEmail: true, detail: true, createdAt: true, admin: { select: { email: true } } },
    }),
  ]);

  const lastSeen = new Map(lastSessions.map((row) => [row.userId, row._max.lastSeenAt]));
  const lastMcp = new Map(lastActivities.map((row) => [row.userId, row._max.createdAt]));
  const openSessions = new Map(sessionsPerUser.map((row) => [row.userId, row._count._all]));

  const accounts: AdminAccount[] = users.map((user) => {
    const seen = lastSeen.get(user.id) ?? null;
    const mcp = lastMcp.get(user.id) ?? null;
    const lastActivityAt = [seen, mcp].filter((d): d is Date => d !== null).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
      emailVerifiedAt: user.emailVerifiedAt,
      createdAt: user.createdAt,
      lastSeenAt: lastActivityAt,
      state: stateOf(user),
      purgeAt: user.adminDeletedAt ? new Date(user.adminDeletedAt.getTime() + ADMIN_BIN_DAYS * 24 * 60 * 60 * 1000) : null,
      counts: {
        applications: user._count.applications,
        documents: user._count.documents,
        leads: user._count.leads,
        activeSessions: openSessions.get(user.id) ?? 0,
      },
      xp: user.xp,
      lastActivityAt,
    };
  });

  const rank: Record<AdminAccountState, number> = { bin: 0, suspended: 1, active: 2 };
  accounts.sort((a, b) => {
    if (rank[a.state] !== rank[b.state]) return rank[a.state] - rank[b.state];
    if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
    return (b.lastSeenAt?.getTime() ?? 0) - (a.lastSeenAt?.getTime() ?? 0);
  });

  const now = Date.now();
  const expiredBinIds = accounts
    .filter((a) => a.state === "bin" && a.purgeAt && a.purgeAt.getTime() <= now)
    .map((a) => a.id);

  const signals = await getAdminSignals(accounts);

  return {
    signals,
    readAt: new Date(now),
    counts: {
      accounts: accounts.filter((a) => a.state !== "bin").length,
      admins: accounts.filter((a) => a.isAdmin && a.state === "active").length,
      suspended: accounts.filter((a) => a.state === "suspended").length,
      inBin: accounts.filter((a) => a.state === "bin").length,
      activeSessions: [...openSessions.values()].reduce((sum, n) => sum + n, 0),
      signedInThisWeek: accounts.filter((a) => a.lastSeenAt && a.lastSeenAt >= weekAgo).length,
    },
    accounts,
    recentActions: actionLog.map((row) => ({
      id: row.id,
      action: row.action,
      targetEmail: row.targetEmail,
      detail: row.detail,
      createdAt: row.createdAt,
      adminEmail: row.admin.email,
      targetId: row.targetUserId,
    })),
    expiredBinIds,
  };
}

/**
 * Erases every bin account whose 30 days are over.
 *
 * There is no scheduler on this deployment, so this runs when an
 * administrator opens the screen: the bin's promise holds for anyone who
 * looks, and a script (scripts/purge-admin-bin.ts) can sweep the rest from
 * cron. It deliberately does not call revalidatePath: it is called during a
 * render, where that is not allowed, and the page reads the result right
 * after.
 */
export async function purgeExpiredBinAccounts(): Promise<number> {
  const admin = await requireAdmin();
  const expired = await prisma.user.findMany({
    where: { adminDeletedAt: { not: null, lte: new Date(Date.now() - ADMIN_BIN_DAYS * 24 * 60 * 60 * 1000) }, id: { not: admin.id } },
    select: { id: true, email: true },
  });
  for (const account of expired) {
    await prisma.$transaction([
      prisma.adminAction.updateMany({ where: { targetUserId: account.id }, data: { targetUserId: null } }),
      prisma.session.deleteMany({ where: { userId: account.id } }),
      prisma.authToken.deleteMany({ where: { userId: account.id } }),
      prisma.user.delete({ where: { id: account.id } }),
    ]);
    await prisma.adminAction.create({ data: { adminId: admin.id, targetEmail: account.email, action: "PURGE", detail: "Effacé définitivement après 30 jours" } });
  }
  return expired.length;
}
