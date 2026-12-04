import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { computeStats, type StatApplication, type StatsSummary } from "@/lib/stats";

/**
 * The stats page's data.
 *
 * Read from the account's own applications and their status log. The log is
 * where the date of the first answer comes from: the app records a
 * STATUS_CHANGE row each time a status moves, and the first one whose new
 * label is a response stage is the answer. Nothing new is stored for this.
 */
export async function getStats(): Promise<StatsSummary> {
  const { id: userId } = await requireUser();

  const [applications, stages, changes] = await Promise.all([
    prisma.application.findMany({
      where: { userId, deletedAt: null },
      select: { id: true, title: true, createdAt: true, appliedAt: true, source: true, statusId: true, company: { select: { name: true } } },
    }),
    prisma.pipelineStage.findMany({ select: { id: true, key: true, label: true } }),
    prisma.activity.findMany({
      where: { type: "STATUS_CHANGE", application: { userId } },
      select: { applicationId: true, summary: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const stageKeyById = new Map(stages.map((stage) => [stage.id, stage.key]));
  const stageKeyByLabel = new Map(stages.map((stage) => [stage.label, stage.key]));
  // "Statut : En préparation → Envoyée" -> the label on the right.
  const nextLabel = (summary: string) => summary.split("→").pop()?.trim();

  const firstResponse = new Map<string, Date>();
  for (const change of changes) {
    const label = nextLabel(change.summary);
    const key = label ? stageKeyByLabel.get(label) : undefined;
    if (!key || !["INTERVIEW", "OFFER", "REJECTED"].includes(key)) continue;
    if (!firstResponse.has(change.applicationId)) firstResponse.set(change.applicationId, change.createdAt);
  }

  const rows: StatApplication[] = applications.map((application) => ({
    id: application.id,
    company: application.company.name,
    source: application.source,
    stageKey: stageKeyById.get(application.statusId) ?? "SAVED",
    createdAt: application.createdAt,
    appliedAt: application.appliedAt,
    respondedAt: firstResponse.get(application.id) ?? null,
  }));

  return computeStats(rows);
}
