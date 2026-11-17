import { prisma } from "@/lib/prisma";
import { getActiveProfileId } from "@/lib/data/active-profile";

export type ActivityType =
  | "CREATED"
  | "STATUS_CHANGE"
  | "APPLIED"
  | "FOLLOW_UP"
  | "NOTE"
  | "DOCUMENT"
  | "INTERVIEW_PREP"
  | "COVER_LETTER"
  | "CV";

/**
 * Appends one entry to an application's timeline. Best-effort: a logging
 * failure must never break the underlying mutation the user asked for.
 */
export async function logActivity(applicationId: string, type: ActivityType, summary: string) {
  try {
    await prisma.activity.create({ data: { applicationId, type, summary } });
  } catch (error) {
    console.error("Failed to log activity:", error instanceof Error ? error.message : error);
  }
}

export async function getApplicationTimeline(applicationId: string) {
  const profileId = await getActiveProfileId();
  return prisma.activity.findMany({
    where: { applicationId, application: { profileId } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export type ActivityFeedEntry = {
  id: string;
  type: ActivityType;
  summary: string;
  /** ISO timestamp — the heatmap groups by the viewer's local day. */
  createdAt: string;
  applicationId: string;
  companyName: string;
  applicationTitle: string;
};

/**
 * The activity feed behind the calendar heatmap: every timeline entry of the
 * active profile, newest first. Rows are returned raw (not pre-bucketed) so
 * the client can group them by its own timezone rather than the server's.
 */
export async function getActivityFeed(days = 380): Promise<ActivityFeedEntry[]> {
  const profileId = await getActiveProfileId();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const rows = await prisma.activity.findMany({
    where: { createdAt: { gte: since }, application: { profileId } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      summary: true,
      createdAt: true,
      applicationId: true,
      application: { select: { title: true, company: { select: { name: true } } } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    type: row.type as ActivityType,
    summary: row.summary,
    createdAt: row.createdAt.toISOString(),
    applicationId: row.applicationId,
    companyName: row.application.company.name,
    applicationTitle: row.application.title,
  }));
}
