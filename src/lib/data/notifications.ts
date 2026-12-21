import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { getSettings } from "@/lib/data/settings";
import { TERMINAL_STAGE_KEYS } from "@/lib/constants";
import { daysUntil, safeJsonParse } from "@/lib/utils";
import { groupIntoSessions } from "@/lib/mcp/change-log";

/** How far back the bell shows an assistant's sessions. */
const ASSISTANT_ALERT_DAYS = 7;

export type SmartAlert = {
  id: string;
  severity: "info" | "warning" | "critical";
  message: string;
  href: string;
  category: "deadline" | "next-action" | "stale" | "assistant";
  date: Date;
  /** Already seen in the bell - cleared when the panel is opened. */
  read: boolean;
};

/**
 * Every alert here is derived live from opportunities using the thresholds
 * in Settings, and from the assistants' change history - nothing is persisted, so there is never a stale
 * notification to clean up. This is the single source for both the bell in
 * the topbar and Home's "Actions à faire".
 */
export async function getSmartAlerts(): Promise<SmartAlert[]> {
  const [{ id: userId }, settings] = await Promise.all([requireUser(), getSettings()]);

  const [activeApplications, owner, assistantChanges] = await Promise.all([
    prisma.application.findMany({
      where: { userId, deletedAt: null, status: { key: { notIn: TERMINAL_STAGE_KEYS } } },
      include: { company: true, status: true },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { readAlertIds: true } }),
    prisma.mcpChange.findMany({
      where: { userId, createdAt: { gte: new Date(Date.now() - ASSISTANT_ALERT_DAYS * 86_400_000) } },
      orderBy: { createdAt: "desc" },
      take: 300,
      select: { id: true, connectionId: true, connectionName: true, createdAt: true, revertedAt: true },
    }),
  ]);

  const readIds = new Set(safeJsonParse<string[]>(owner?.readAlertIds, []));
  const alerts: Omit<SmartAlert, "read">[] = [];

  for (const app of activeApplications) {
    // 1. Deadlines approaching
    if (app.deadline) {
      const d = daysUntil(app.deadline);
      if (d !== null && d <= settings.deadlineWarningDays) {
        alerts.push({
          id: `deadline-${app.id}`,
          severity: d < 0 ? "critical" : d <= 1 ? "critical" : "warning",
          category: "deadline",
          message:
            d < 0
              ? `Deadline dépassée pour ${app.company.name} (${app.title})`
              : d === 0
                ? `Deadline ${app.company.name} aujourd'hui`
                : `Deadline ${app.company.name} dans ${d} jour${d > 1 ? "s" : ""}`,
          href: `/opportunities/${app.id}`,
          date: app.deadline,
        });
      }
    }

    // 2. Next action due (follow-up, finishing an application, an
    // interview to prepare... whatever the user set as nextAction).
    if (app.nextActionDate) {
      const d = daysUntil(app.nextActionDate);
      if (d !== null && d <= 0) {
        const label = app.nextAction || "Action à faire";
        alerts.push({
          id: `next-action-${app.id}`,
          severity: d < -2 ? "critical" : "warning",
          category: "next-action",
          message: d === 0 ? `${label} · ${app.company.name} (aujourd'hui)` : `${label} · ${app.company.name} (en retard de ${-d} j)`,
          href: `/opportunities/${app.id}`,
          date: app.nextActionDate,
        });
      }
    }

    // 3. Stale opportunities (applied but silent for too long)
    const reference = app.lastInteractionAt ?? app.appliedAt ?? app.discoveredAt;
    if (reference && app.appliedAt) {
      const daysSince = -1 * (daysUntil(reference) ?? 0);
      if (daysSince > settings.staleOpportunityDays) {
        alerts.push({
          id: `stale-${app.id}`,
          severity: daysSince > settings.staleOpportunityDays * 2 ? "critical" : "warning",
          category: "stale",
          message: `${app.company.name} : sans réponse depuis ${daysSince} jours`,
          href: `/opportunities/${app.id}`,
          date: reference,
        });
      }
    }
  }

  // 4. What an assistant changed, one alert per session. Keyed on its newest
  // change, so a session that goes on comes back as unread.
  for (const session of groupIntoSessions(assistantChanges)) {
    const pending = session.rows.filter((row) => !row.revertedAt).length;
    if (!pending) continue;
    alerts.push({
      id: `assistant-${session.rows[0].id}`,
      severity: "info",
      category: "assistant",
      message: `${session.connectionName} a fait ${pending} modification${pending > 1 ? "s" : ""}`,
      href: "/agent?tab=historique",
      date: session.rows[0].createdAt,
    });
  }

  return alerts
    .map((alert) => ({ ...alert, read: readIds.has(alert.id) }))
    .sort((a, b) => {
      const order = { critical: 0, warning: 1, info: 2 };
      if (order[a.severity] !== order[b.severity]) return order[a.severity] - order[b.severity];
      return a.date.getTime() - b.date.getTime();
    });
}
