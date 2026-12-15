"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { ensureApplicationPipelineStages } from "@/lib/data/pipeline-stages";
import { logActivity } from "@/lib/data/activity";
import { awardXp, applicationKey } from "@/lib/progress/award";

export async function discardLead(id: string) {
  const { id: userId } = await requireUser();
  await prisma.lead.updateMany({ where: { id, userId }, data: { status: "DISCARDED" } });
  revalidatePath("/", "layout"); // the Agent IA badge counts the leads
}

export async function deleteLead(id: string) {
  const { id: userId } = await requireUser();
  await prisma.lead.deleteMany({ where: { id, userId } });
  revalidatePath("/", "layout"); // the Agent IA badge counts the leads
}

/** Turns a staged lead into a real opportunity the user can open. Advertised
 * offers keep their posting URL; spontaneous targets become a prospect with
 * the outreach channel and contact carried over. */
export async function convertLead(leadId: string) {
  const { id: userId } = await requireUser();
  const lead = await prisma.lead.findFirst({ where: { id: leadId, userId } });
  if (!lead) throw new Error("Cette piste n'existe pas dans le profil actif.");
  const stages = await ensureApplicationPipelineStages();
  const savedStage = stages.find((stage) => stage.key === "SAVED");
  if (!savedStage) throw new Error('Statut "Sauvegardée" introuvable.');

  const spontaneous = lead.kind === "SPONTANEOUS";

  const companyName =
    lead.company?.trim() ||
    (lead.url ? new URL(lead.url).hostname.replace(/^www\./, "") : "Entreprise inconnue");

  const company =
    (await prisma.company.findFirst({ where: { name: companyName } })) ??
    (await prisma.company.create({ data: { name: companyName } }));

  let countryId: string | undefined;
  const countryName = lead.country?.trim();
  if (countryName) {
    const country = await prisma.country.upsert({
      where: { name: countryName },
      create: { name: countryName },
      update: {},
    });
    countryId = country.id;
  }

  let cityId: string | undefined;
  const cityName = lead.city?.trim();
  if (cityName && countryId) {
    const city = await prisma.city.upsert({
      where: { name_countryId: { name: cityName, countryId } },
      create: { name: cityName, countryId },
      update: {},
    });
    cityId = city.id;
  }

  const application = await prisma.application.create({
    data: {
      userId,
      title: lead.role?.trim() || (spontaneous ? "Candidature spontanée" : "À qualifier"),
      companyId: company.id,
      countryId,
      cityId,
      jobUrl: lead.url,
      applicationType: spontaneous ? "SPONTANEOUS" : "ADVERTISED",
      targetRole: spontaneous ? lead.role?.trim() || null : null,
      outreachChannel: spontaneous ? lead.channel : null,
      recipientName: spontaneous ? lead.contactName : null,
      recipientValue: spontaneous ? lead.contactValue : null,
      source: spontaneous ? "Candidature spontanée" : lead.source ?? "Piste",
      statusId: savedStage.id,
      discoveredAt: new Date(),
      notes: lead.description ?? lead.note,
      nextAction: spontaneous ? "Préparer le message de prise de contact" : "Analyser l'offre",
    },
  });

  await prisma.lead.updateMany({ where: { id: leadId, userId }, data: { status: "CONVERTED" } });
  await logActivity(application.id, "CREATED", spontaneous ? "Candidature créée depuis une piste spontanée" : "Candidature créée depuis une piste");
  await awardXp(userId, "OFFER_ADDED", { key: applicationKey("OFFER_ADDED", application.id) });

  revalidatePath("/", "layout"); // the Agent IA badge counts the leads
  revalidatePath("/opportunities");
  return application.id;
}
