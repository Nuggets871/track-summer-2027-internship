import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { profileDisplayName } from "@/lib/data/profile";

/**
 * A real .xlsx workbook, not a CSV renamed. Two sheets: the application log
 * (what a job centre or an advisor reads) and a monthly summary (what shows
 * the rhythm of the search at a glance).
 */

export async function buildApplicationsWorkbook(): Promise<Buffer> {
  const { id: userId } = await requireUser();

  const [user, applications] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, firstName: true, lastName: true, email: true },
    }),
    prisma.application.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ appliedAt: "desc" }, { updatedAt: "desc" }],
      select: {
        title: true,
        jobUrl: true,
        source: true,
        appliedAt: true,
        deadline: true,
        nextAction: true,
        nextActionDate: true,
        salaryAmount: true,
        salaryCurrency: true,
        createdAt: true,
        company: { select: { name: true } },
        country: { select: { name: true } },
        city: { select: { name: true } },
        status: { select: { label: true } },
        jobAnalysis: { select: { matchScore: true } },
      },
    }),
  ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Stage Copilot";
  workbook.created = new Date();

  // Sheet 1: the log.
  const sheet = workbook.addWorksheet("Candidatures", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Entreprise", key: "company", width: 26 },
    { header: "Poste", key: "title", width: 34 },
    { header: "Ville", key: "city", width: 16 },
    { header: "Pays", key: "country", width: 16 },
    { header: "Statut", key: "status", width: 16 },
    { header: "Envoyée le", key: "appliedAt", width: 14 },
    { header: "Deadline", key: "deadline", width: 14 },
    { header: "Prochaine action", key: "nextAction", width: 30 },
    { header: "Prévue le", key: "nextActionDate", width: 14 },
    { header: "Source", key: "source", width: 18 },
    { header: "Lien", key: "jobUrl", width: 40 },
    { header: "Correspondance", key: "match", width: 14 },
  ];

  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3CA146" } };
  header.alignment = { vertical: "middle" };
  header.height = 22;

  for (const application of applications) {
    const row = sheet.addRow({
      company: application.company.name,
      title: application.title,
      city: application.city?.name ?? "",
      country: application.country?.name ?? "",
      status: application.status.label,
      appliedAt: application.appliedAt ?? null,
      deadline: application.deadline ?? null,
      nextAction: application.nextAction ?? "",
      nextActionDate: application.nextActionDate ?? null,
      source: application.source ?? "",
      jobUrl: application.jobUrl ?? "",
      match: application.jobAnalysis?.matchScore != null ? application.jobAnalysis.matchScore / 100 : null,
    });
    row.getCell("appliedAt").numFmt = "dd/mm/yyyy";
    row.getCell("deadline").numFmt = "dd/mm/yyyy";
    row.getCell("nextActionDate").numFmt = "dd/mm/yyyy";
    row.getCell("match").numFmt = "0%";
    if (application.jobUrl) {
      row.getCell("jobUrl").value = { text: application.jobUrl, hyperlink: application.jobUrl };
      row.getCell("jobUrl").font = { color: { argb: "FF1F6F2A" }, underline: true };
    }
  }

  sheet.autoFilter = { from: "A1", to: `L${Math.max(1, applications.length + 1)}` };
  sheet.eachRow((row, index) => {
    if (index > 1 && index % 2 === 0) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F7F5" } };
    }
  });

  // Sheet 2: the month-by-month rhythm.
  const summary = workbook.addWorksheet("Par mois");
  summary.columns = [
    { header: "Mois", key: "month", width: 18 },
    { header: "Candidatures envoyées", key: "sent", width: 22 },
    { header: "Entretiens", key: "interviews", width: 14 },
    { header: "Offres", key: "offers", width: 12 },
  ];
  summary.getRow(1).font = { bold: true };

  const byMonth = new Map<string, { sent: number; interviews: number; offers: number }>();
  const monthKey = (date: Date) => new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(date);

  for (const application of applications) {
    const reference = application.appliedAt ?? application.createdAt;
    const key = monthKey(reference);
    const bucket = byMonth.get(key) ?? { sent: 0, interviews: 0, offers: 0 };
    if (application.appliedAt) bucket.sent += 1;
    if (application.status.label === "Entretien") bucket.interviews += 1;
    if (application.status.label === "Offre") bucket.offers += 1;
    byMonth.set(key, bucket);
  }

  for (const [month, bucket] of byMonth) {
    summary.addRow({ month, sent: bucket.sent, interviews: bucket.interviews, offers: bucket.offers });
  }

  // A small identity block, so the file stands on its own when sent.
  summary.addRow([]);
  summary.addRow(["Recherche de", profileDisplayName(user)]);
  summary.addRow(["Export du", new Date()]).getCell(2).numFmt = "dd/mm/yyyy";

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
