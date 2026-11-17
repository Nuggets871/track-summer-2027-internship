"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { ensureApplicationPipelineStages } from "@/lib/data/pipeline-stages";
import { getSettings } from "@/lib/data/settings";
import { logActivity } from "@/lib/data/activity";
import { awardXp, applicationKey } from "@/lib/progress/award";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

const applicationUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  companyName: z.string().min(1).optional(),
  countryName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  city: z.preprocess(emptyToNull, z.string().nullable().optional()),
  remotePossible: z.boolean().optional(),
  jobUrl: z.preprocess(emptyToNull, z.string().url("URL invalide").nullable().optional()),
  source: z.preprocess(emptyToNull, z.string().nullable().optional()),
  deadline: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  potentialStartDate: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  durationMonths: z.preprocess(emptyToNull, z.coerce.number().int().nullable().optional()),
  salaryAmount: z.preprocess(emptyToNull, z.coerce.number().nullable().optional()),
  salaryCurrency: z.preprocess(emptyToNull, z.string().nullable().optional()),
  appliedAt: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  statusId: z.string().min(1).optional(),
  nextAction: z.preprocess(emptyToNull, z.string().nullable().optional()),
  nextActionDate: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().nullable().optional()),
  interviewPrepNotes: z.preprocess(emptyToNull, z.string().nullable().optional()),
});

export type ApplicationUpdateInput = z.infer<typeof applicationUpdateSchema>;

/** Mutations are scoped to the active workspace: an id belonging to another
 * profile must never be readable or writable through the UI. */
async function assertActiveApplication(id: string) {
  const { id: userId } = await requireUser();
  const found = await prisma.application.findFirst({ where: { id, userId }, select: { id: true } });
  if (!found) throw new Error("Opportunité introuvable dans ce profil.");
  return userId;
}

function revalidateApplicationPaths(id?: string) {
  revalidatePath("/", "layout");
  revalidatePath("/opportunities");
  revalidatePath("/calendar");
  if (id) revalidatePath(`/opportunities/${id}`);
}

/**
 * Updates the editable fields of an opportunity from its detail page.
 * `companyName`/`countryName` are plain strings here (not foreign keys) —
 * they upsert the underlying Company/Country rows so the simple UI never
 * has to deal with ids.
 */
export async function updateApplication(id: string, raw: ApplicationUpdateInput) {
  await assertActiveApplication(id);
  const data = applicationUpdateSchema.parse(raw);
  const { companyName, countryName, city, ...rest } = data;

  await prisma.$transaction(async (tx) => {
    let companyId: string | undefined;
    if (companyName) {
      // Company.name has no unique constraint (deliberately, to allow
      // same-named companies in different contexts) — find-or-create.
      const company =
        (await tx.company.findFirst({ where: { name: companyName } })) ??
        (await tx.company.create({ data: { name: companyName } }));
      companyId = company.id;
    }

    let countryId: string | null | undefined;
    if (countryName !== undefined) {
      if (countryName) {
        const country = await tx.country.upsert({
          where: { name: countryName },
          update: {},
          create: { name: countryName },
        });
        countryId = country.id;
      } else {
        countryId = null;
      }
    }

    let cityId: string | null | undefined;
    if (city !== undefined) {
      const effectiveCountryId = countryId ?? (await tx.application.findUnique({ where: { id }, select: { countryId: true } }))?.countryId;
      if (city && effectiveCountryId) {
        const cityRow = await tx.city.upsert({
          where: { name_countryId: { name: city, countryId: effectiveCountryId } },
          update: {},
          create: { name: city, countryId: effectiveCountryId },
        });
        cityId = cityRow.id;
      } else {
        cityId = null;
      }
    }

    await tx.application.update({
      where: { id },
      data: {
        ...rest,
        ...(companyId ? { companyId } : {}),
        ...(countryId !== undefined ? { countryId } : {}),
        ...(cityId !== undefined ? { cityId } : {}),
      },
    });
  });

  revalidateApplicationPaths(id);
}

export async function updateApplicationStatus(id: string, statusId: string) {
  const userId = await assertActiveApplication(id);
  const [previous, next] = await Promise.all([
    prisma.application.findUnique({ where: { id }, select: { status: { select: { key: true, label: true } } } }),
    prisma.pipelineStage.findUnique({ where: { id: statusId }, select: { key: true, label: true } }),
  ]);

  await prisma.application.update({ where: { id }, data: { statusId, lastInteractionAt: new Date() } });

  if (next && previous?.status.label !== next.label) {
    await logActivity(id, "STATUS_CHANGE", `Statut : ${previous?.status.label ?? "?"} → ${next.label}`);
  }

  // Progress follows the pipeline. Keys make each milestone count once per
  // application, so moving back and forth cannot farm points.
  if (next && previous?.status.key !== next.key) {
    if (next.key === "APPLIED") await awardXp(userId, "APPLIED", { key: applicationKey("APPLIED", id) });
    if (next.key === "INTERVIEW") await awardXp(userId, "INTERVIEW", { key: applicationKey("INTERVIEW", id) });
    if (next.key === "OFFER") await awardXp(userId, "OFFER_RECEIVED", { key: applicationKey("OFFER_RECEIVED", id) });
  }

  revalidateApplicationPaths(id);
}

/**
 * One-click shortcut from "En préparation" to "Envoyée". Records appliedAt,
 * stamps the last interaction, and schedules the next follow-up from the
 * `followUpRuleDays` setting so nothing silently slips through.
 */
export async function markApplicationAsSent(id: string) {
  const userId = await assertActiveApplication(id);
  const [stages, current, settings] = await Promise.all([
    ensureApplicationPipelineStages(),
    prisma.application.findUniqueOrThrow({ where: { id }, select: { appliedAt: true } }),
    getSettings(),
  ]);
  const appliedStage = stages.find((s) => s.key === "APPLIED");
  if (!appliedStage) throw new Error('Statut "Envoyée" introuvable.');

  const now = new Date();
  const followUpAt = new Date(now.getTime() + settings.followUpRuleDays * 24 * 60 * 60 * 1000);

  await prisma.application.update({
    where: { id },
    data: {
      statusId: appliedStage.id,
      appliedAt: current.appliedAt ?? now,
      lastInteractionAt: now,
      followUpAt,
      nextAction: "Relancer si aucune réponse",
      nextActionDate: followUpAt,
    },
  });
  await logActivity(id, "APPLIED", `Candidature envoyée — relance planifiée dans ${settings.followUpRuleDays} jours`);
  await awardXp(userId, "APPLIED", { key: applicationKey("APPLIED", id) });
  revalidateApplicationPaths(id);
}

/** Soft delete: the row stops appearing everywhere but stays restorable. */
export async function deleteApplication(id: string) {
  const { id: userId } = await requireUser();
  await prisma.application.updateMany({ where: { id, userId }, data: { deletedAt: new Date() } });
  revalidateApplicationPaths();
}

export async function restoreApplication(id: string) {
  const { id: userId } = await requireUser();
  await prisma.application.updateMany({ where: { id, userId }, data: { deletedAt: null } });
  revalidateApplicationPaths(id);
}

export async function purgeApplication(id: string) {
  const { id: userId } = await requireUser();
  await prisma.application.deleteMany({ where: { id, userId } });
  revalidateApplicationPaths();
}

export async function purgeTrash() {
  const { id: userId } = await requireUser();
  await prisma.application.deleteMany({ where: { userId, deletedAt: { not: null } } });
  revalidateApplicationPaths();
}

const spontaneousApplicationSchema = z.object({
  companyName: z.string().trim().min(1, "L'entreprise est requise"),
  targetRole: z.string().trim().min(1, "Précisez le rôle ou domaine visé"),
  channel: z.enum(["EMAIL", "LINKEDIN", "WEBSITE", "CONTACT", "OTHER"]),
  recipientName: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  recipientValue: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  companyResearch: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  availability: z.preprocess(emptyToNull, z.string().trim().nullable().optional()),
  action: z.enum(["PREPARE", "ALREADY_APPLIED"]),
});

export type SpontaneousApplicationInput = z.infer<typeof spontaneousApplicationSchema>;

/** Creates a lightweight prospect without inventing a job description or a
 * compatibility percentage. The preparation workspace will instead use the
 * user's company research, target role and channel to build a grounded angle. */
export async function createSpontaneousApplication(raw: SpontaneousApplicationInput) {
  const data = spontaneousApplicationSchema.parse(raw);
  const [{ id: userId }, stages, company, settings] = await Promise.all([
    requireUser(),
    ensureApplicationPipelineStages(),
    prisma.company.findFirst({ where: { name: data.companyName } }),
    getSettings(),
  ]);
  const companyRow = company ?? (await prisma.company.create({ data: { name: data.companyName } }));
  const sent = data.action === "ALREADY_APPLIED";
  const stage = stages.find((item) => item.key === (sent ? "APPLIED" : "PREPARING"));
  if (!stage) throw new Error("Statut de candidature introuvable");

  const now = new Date();
  const followUpAt = sent ? new Date(now.getTime() + settings.followUpRuleDays * 24 * 60 * 60 * 1000) : null;
  const application = await prisma.application.create({
    data: {
      userId,
      title: data.targetRole,
      targetRole: data.targetRole,
      companyId: companyRow.id,
      statusId: stage.id,
      applicationType: "SPONTANEOUS",
      outreachChannel: data.channel,
      recipientName: data.recipientName,
      recipientValue: data.recipientValue,
      companyResearch: data.companyResearch,
      notes: [data.notes, data.availability ? `Disponibilité : ${data.availability}` : null].filter(Boolean).join("\n\n") || null,
      source: "Candidature spontanée",
      discoveredAt: now,
      appliedAt: sent ? now : null,
      lastInteractionAt: now,
      followUpAt,
      nextAction: sent ? "Relancer si aucune réponse" : "Préparer le message de prise de contact",
      nextActionDate: followUpAt,
    },
  });

  await logActivity(application.id, "CREATED", sent ? "Candidature spontanée enregistrée (déjà contactée)" : "Candidature spontanée créée");
  await awardXp(userId, "OFFER_ADDED", { key: applicationKey("OFFER_ADDED", application.id) });
  if (sent) await awardXp(userId, "APPLIED", { key: applicationKey("APPLIED", application.id) });
  revalidateApplicationPaths(application.id);
  return application;
}
