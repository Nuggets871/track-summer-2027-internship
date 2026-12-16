import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { TERMINAL_STAGE_KEYS } from "@/lib/constants";
import { daysUntil } from "@/lib/utils";

/**
 * What the home screen needs to answer one question: what do I do today?
 *
 * Everything here is derived from the account's own rows, in one round of
 * queries, so the first screen stays fast.
 */

export type TodayItem = {
  id: string;
  applicationId: string;
  kind: "deadline" | "action" | "followup";
  company: string;
  title: string;
  label: string;
  /** Negative when overdue. */
  days: number;
  /** The day it falls on: the deadline, or the date of the action. */
  date: Date;
  href: string;
};

export type HomeData = {
  counts: {
    active: number;
    sent: number;
    interviews: number;
    offers: number;
  };
  today: TodayItem[];
  recent: {
    id: string;
    applicationId: string;
    company: string;
    title: string;
    status: string;
    statusKey: string;
    statusColor: string;
    matchScore: number | null;
    updatedAt: Date;
  }[];
  /** Every application still in the journey (archived ones aside), for the
   * home scene: one figure each, with what its tooltip says. */
  pipeline: { id: string; stage: string; company: string; status: string; deadline: Date | null }[];
  profileReady: boolean;
  hasCv: boolean;
  hasCoverLetter: boolean;
  totalApplications: number;
};

export async function getHomeData(): Promise<HomeData> {
  const { id: userId } = await requireUser();

  const [applications, user] = await Promise.all([
    prisma.application.findMany({
      where: { userId, deletedAt: null },
      select: {
        id: true,
        title: true,
        deadline: true,
        nextAction: true,
        nextActionDate: true,
        appliedAt: true,
        followUpAt: true,
        updatedAt: true,
        company: { select: { name: true } },
        status: { select: { key: true, label: true, color: true } },
        jobAnalysis: { select: { matchScore: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { skills: true, educationLevel: true, experiences: true, cvRawText: true, coverLetterReference: true },
    }),
  ]);

  const active = applications.filter((application) => !TERMINAL_STAGE_KEYS.includes(application.status.key));

  const today: TodayItem[] = [];
  for (const application of active) {
    const base = {
      applicationId: application.id,
      company: application.company.name,
      title: application.title,
      href: `/opportunities/${application.id}`,
    };

    if (application.deadline) {
      const days = daysUntil(application.deadline);
      if (days !== null && days <= 7) {
        today.push({
          ...base,
          id: `deadline-${application.id}`,
          kind: "deadline",
          label: days < 0 ? "Deadline dépassée" : days === 0 ? "Deadline aujourd'hui" : `Deadline dans ${days} j`,
          days,
          date: application.deadline,
        });
      }
    }

    if (application.nextActionDate) {
      const days = daysUntil(application.nextActionDate);
      if (days !== null && days <= 0) {
        today.push({
          ...base,
          id: `action-${application.id}`,
          kind: "action",
          label: application.nextAction || "Action à faire",
          days,
          date: application.nextActionDate,
        });
      }
    } else if (application.followUpAt && application.appliedAt) {
      const days = daysUntil(application.followUpAt);
      if (days !== null && days <= 0) {
        today.push({ ...base, id: `followup-${application.id}`, kind: "followup", label: "Relancer", days, date: application.followUpAt });
      }
    }
  }

  today.sort((a, b) => a.days - b.days);

  return {
    counts: {
      active: active.length,
      sent: applications.filter((application) => application.appliedAt !== null).length,
      interviews: applications.filter((application) => application.status.key === "INTERVIEW").length,
      offers: applications.filter((application) => application.status.key === "OFFER").length,
    },
    today: today.slice(0, 5),
    recent: applications.slice(0, 5).map((application) => ({
      id: application.id,
      applicationId: application.id,
      company: application.company.name,
      title: application.title,
      status: application.status.label,
      statusKey: application.status.key,
      statusColor: application.status.color,
      matchScore: application.jobAnalysis?.matchScore ?? null,
      updatedAt: application.updatedAt,
    })),
    pipeline: applications
      .filter((application) => application.status.key !== "ARCHIVED")
      .map((application) => ({
        id: application.id,
        stage: application.status.key,
        company: application.company.name,
        status: application.status.label,
        deadline: application.deadline,
      })),
    profileReady: Boolean(user.skills || user.educationLevel || user.experiences),
    hasCv: Boolean(user.cvRawText),
    hasCoverLetter: Boolean(user.coverLetterReference),
    totalApplications: applications.length,
  };
}
