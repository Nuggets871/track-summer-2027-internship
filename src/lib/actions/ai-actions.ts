"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { getProfile } from "@/lib/data/profile";
import { generateCoverLetter, type CoverLetterTone, type CoverLetterLanguage } from "@/lib/ai/prompts/cover-letter";
import { optimizeCvForJob, type CvOptimizationResult } from "@/lib/ai/prompts/cv-optimization";
import { generateTailoredCv, refineTailoredCv, type CvLanguage } from "@/lib/ai/prompts/cv-generation";
import { generateInterviewPrep } from "@/lib/ai/prompts/interview-prep";
import { aiChat, isAiConfigured } from "@/lib/ai/provider";
import { safeJsonParse } from "@/lib/utils";
import type { ChatMessage } from "@/lib/ai/types";
import { skillKey } from "@/lib/skill-normalization";
import { buildProfileContext } from "@/lib/ai/profile-context";
import { buildCvFromProfile } from "@/lib/cv-from-profile";
import { normalizeCvContent, parseCvContent, type CvContent } from "@/lib/cv-content";
import { selectRelevantCvContent } from "@/lib/cv-selection";
import { logActivity } from "@/lib/data/activity";
import { awardXp, applicationKey } from "@/lib/progress/award";

async function buildProfileSummary() {
  const profile = await getProfile();
  return buildProfileContext(profile, { includeContact: false, includeCv: true });
}

async function getApplicationContext(applicationId: string) {
  const { id: userId } = await requireUser();
  const application = await prisma.application.findFirst({
    where: { id: applicationId, userId },
    include: { company: true, jobAnalysis: true, coverLetter: true, generatedCv: true },
  });
  if (!application) throw new Error("Opportunité introuvable dans ce profil.");
  return application;
}

/** Guards the actions that write a child row by application id without
 * reading the application first. */
async function assertActiveApplication(applicationId: string) {
  const { id: userId } = await requireUser();
  const found = await prisma.application.findFirst({ where: { id: applicationId, userId }, select: { id: true } });
  if (!found) throw new Error("Opportunité introuvable dans ce profil.");
}

function matchedSkillsFor(requiredSkillsJson: string | null | undefined, profileSkills: string[]): string[] {
  const required = safeJsonParse<string[]>(requiredSkillsJson, []);
  const profileKeys = new Set(profileSkills.map(skillKey));
  return required.filter((r) => profileKeys.has(skillKey(r)));
}

// --- Cover letter -----------------------------------------------------

export async function generateCoverLetterForApplication(
  applicationId: string,
  tone: CoverLetterTone,
  language: CoverLetterLanguage,
) {
  const application = await getApplicationContext(applicationId);
  const profile = await getProfile();
  const matchedSkills = matchedSkillsFor(application.jobAnalysis?.requiredSkills, profile.skills);

  const content = await generateCoverLetter({
    companyName: application.company.name,
    title: application.title,
    jobDescription: application.jobAnalysis?.rawExtractedText?.slice(0, 5000) ?? application.companyResearch ?? null,
    matchedSkills,
    profileSummary: await buildProfileSummary(),
    tone,
    language,
    referenceLetter: profile.coverLetterReference,
  });

  const usedAi = content !== null;
  const finalContent = content ?? templateCoverLetter(application.title, application.company.name, matchedSkills, profile.fieldOfStudy, profile.firstName, profile.lastName, language);

  const letter = await prisma.coverLetter.upsert({
    where: { applicationId },
    create: { applicationId, companyId: application.companyId, status: "DRAFT", version: "v1", content: finalContent, tone, language, personalizedElements: matchedSkills.join(", ") },
    update: {
      content: finalContent,
      tone,
      language,
      personalizedElements: matchedSkills.join(", "),
      revisionHistory: application.coverLetter?.content ? JSON.stringify([application.coverLetter.content]) : undefined,
    },
  });

  await logActivity(applicationId, "COVER_LETTER", usedAi ? "Lettre de motivation générée par l'IA" : "Modèle de lettre généré");
  await awardXp(application.userId, "DOCUMENT_GENERATED", { key: `document:letter:${applicationId}` });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/letter`);
  return { letter, usedAi };
}
export async function refineCoverLetter(applicationId: string, instruction: string) {
  await assertActiveApplication(applicationId);
  const existing = await prisma.coverLetter.findUnique({ where: { applicationId } });
  const application = await getApplicationContext(applicationId);
  const profile = await getProfile();
  const matchedSkills = matchedSkillsFor(application.jobAnalysis?.requiredSkills, profile.skills);

  const content = await generateCoverLetter({
    companyName: application.company.name,
    title: application.title,
    jobDescription: application.jobAnalysis?.rawExtractedText?.slice(0, 5000) ?? application.companyResearch ?? null,
    matchedSkills,
    profileSummary: await buildProfileSummary(),
    tone: (existing?.tone as CoverLetterTone) ?? "PROFESSIONAL",
    language: (existing?.language as CoverLetterLanguage) ?? "FR",
    referenceLetter: profile.coverLetterReference,
    previousDraft: existing?.content ?? "",
    refineInstruction: instruction,
  });

  if (!content) throw new Error("L'IA n'est pas disponible pour affiner cette lettre. Configurez une clé dans Paramètres > AI.");

  const revisions = safeJsonParse<string[]>(existing?.revisionHistory ?? null, []);
  if (existing?.content) revisions.push(existing.content);
  const history = safeJsonParse<ChatMessage[]>(existing?.chatHistory ?? null, []);
  history.push({ role: "user", content: instruction }, { role: "assistant", content });
  // revisionHistory is capped below, so its length alone would freeze the
  // version at v21 forever once 20 revisions exist. Increment the stored
  // version instead, which is monotonic.
  const currentVersion = Number.parseInt((existing?.version ?? "v1").replace(/^v/i, ""), 10);
  const nextVersion = `v${Number.isFinite(currentVersion) ? currentVersion + 1 : revisions.length + 1}`;
  const letter = await prisma.coverLetter.upsert({
    where: { applicationId },
    create: { applicationId, companyId: application.companyId, content, version: nextVersion },
    update: { content, version: nextVersion, revisionHistory: JSON.stringify(revisions.slice(-20)), chatHistory: JSON.stringify(history.slice(-20)) },
  });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/letter`);
  return letter;
}

export async function restorePreviousCoverLetter(applicationId: string) {
  await assertActiveApplication(applicationId);
  const existing = await prisma.coverLetter.findUniqueOrThrow({ where: { applicationId } });
  const revisions = safeJsonParse<string[]>(existing.revisionHistory, []);
  const previous = revisions.pop();
  if (!previous) throw new Error("Aucune version précédente disponible.");
  const letter = await prisma.coverLetter.update({
    where: { applicationId },
    data: { content: previous, version: `v${Math.max(1, revisions.length + 1)}`, revisionHistory: JSON.stringify(revisions) },
  });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/letter`);
  return letter;
}

export async function askOpportunityAssistantAction(applicationId: string, rawMessage: string) {
  const message = rawMessage.trim();
  if (!message) throw new Error("Écris une question.");
  const [application, profile] = await Promise.all([getApplicationContext(applicationId), getProfile()]);
  const history = safeJsonParse<ChatMessage[]>(application.aiChatHistory, []).slice(-12);
  const context = [
    `ENTREPRISE : ${application.company.name}`,
    `CIBLE : ${application.targetRole ?? application.title}`,
    `TYPE : ${application.applicationType}`,
    `CANAL : ${application.outreachChannel ?? "offre publiée"}`,
    `ANNONCE OU RECHERCHE :\n${application.jobAnalysis?.rawExtractedText?.slice(0, 6000) ?? application.companyResearch ?? "non renseignée"}`,
    `DOSSIER CANDIDAT :\n${buildProfileContext(profile, { includeContact: false, includeCv: false })}`,
    application.coverLetter?.content ? `BROUILLON ACTUEL :\n${application.coverLetter.content}` : "",
  ].filter(Boolean).join("\n\n");
  const reply = await aiChat([
    { role: "system", content: `Tu es un coach de candidature attaché à UNE opportunité. Réponds en français, brièvement et concrètement. N'invente aucune information. Si une donnée manque, dis-le. Appuie chaque conseil sur le contexte fourni.\n\n${context}` },
    ...history,
    { role: "user", content: message },
  ], { temperature: 0.35 });
  if (!reply) throw new Error("L'assistant IA n'est pas disponible.");
  const nextHistory: ChatMessage[] = [...history, { role: "user", content: message }, { role: "assistant", content: reply }];
  await prisma.application.update({ where: { id: applicationId }, data: { aiChatHistory: JSON.stringify(nextHistory.slice(-20)) } });
  revalidatePath(`/opportunities/${applicationId}`);
  return { reply, history: nextHistory };
}

export async function generateSpontaneousMessage(applicationId: string) {
  const [application, profile] = await Promise.all([getApplicationContext(applicationId), getProfile()]);
  if (application.applicationType !== "SPONTANEOUS") throw new Error("Cette candidature n'est pas spontanée.");
  const channel = application.outreachChannel ?? "EMAIL";
  const limit = channel === "LINKEDIN" ? "600 caractères maximum" : "180 mots maximum";
  const reply = await aiChat([
    {
      role: "system",
      content: `Tu rédiges un premier message de candidature spontanée en français pour le canal ${channel}. ${limit}. Pas de tiret cadratin, pas de formule « ce n'est pas X, c'est Y », pas de liste mécanique de qualités ni de cliché. N'invente rien. Le message doit préciser le rôle recherché, une raison propre à l'entreprise et une preuve concrète de valeur issue du profil. N'ajoute pas d'objet d'e-mail ni de signature.`,
    },
    {
      role: "user",
      content: `ENTREPRISE : ${application.company.name}\nRÔLE VISÉ : ${application.targetRole ?? application.title}\nDESTINATAIRE : ${application.recipientName ?? "non précisé"}\nRECHERCHE ENTREPRISE : ${application.companyResearch ?? "non renseignée"}\nPROFIL :\n${buildProfileContext(profile, { includeContact: false, includeCv: false })}`,
    },
  ], { temperature: 0.4 });
  if (!reply) throw new Error("L'IA n'est pas disponible.");
  await prisma.application.update({ where: { id: applicationId }, data: { messageDraft: reply } });
  revalidatePath(`/opportunities/${applicationId}`);
  return reply;
}

export async function saveSpontaneousMessage(applicationId: string, content: string) {
  await assertActiveApplication(applicationId);
  await prisma.application.update({ where: { id: applicationId }, data: { messageDraft: content } });
  revalidatePath(`/opportunities/${applicationId}`);
}

export async function saveCoverLetterContent(applicationId: string, content: string) {
  await assertActiveApplication(applicationId);
  await prisma.coverLetter.upsert({
    where: { applicationId },
    create: { applicationId, content, status: "DRAFT", version: "v1" },
    update: { content },
  });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/letter`);
}

function templateCoverLetter(
  title: string,
  companyName: string,
  matchedSkills: string[],
  fieldOfStudy: string | null,
  firstName: string | null,
  lastName: string | null,
  language: CoverLetterLanguage,
) {
  const name = [firstName, lastName].filter(Boolean).join(" ") || "[Votre nom]";
  if (language === "EN") {
    return `Dear Hiring Team,

I am writing to apply for the ${title} position at ${companyName}.
${matchedSkills.length > 0 ? `\nThe role connects directly with my work on ${matchedSkills.join(", ")}.` : ""}
${fieldOfStudy ? `My background in ${fieldOfStudy} ` : "My background "}gives me a solid base for this role. [Add one or two concrete examples from your experience related to the role.]

I would be glad to discuss how my profile could fit your team.

Best regards,
${name}`;
  }
  return `Madame, Monsieur,

Je souhaite rejoindre ${companyName} au poste de ${title}.
${matchedSkills.length > 0 ? `\nL'offre fait écho à mon travail avec ${matchedSkills.join(", ")}.` : ""}
${fieldOfStudy ? `Ma formation en ${fieldOfStudy} ` : "Ma formation "}constitue une base utile pour ce rôle. [Ajoutez ici 1-2 exemples concrets de votre expérience en lien avec le poste.]

Je serais ravi(e) d'échanger avec vous pour vous présenter plus en détail ma motivation.

Cordialement,
${name}`;
}

// --- Generated CV (tailored to one opportunity) -------------------------

async function cvInput(
  application: Awaited<ReturnType<typeof getApplicationContext>>,
  profile: Awaited<ReturnType<typeof getProfile>>,
  language: CvLanguage,
) {
  const matchedSkills = matchedSkillsFor(application.jobAnalysis?.requiredSkills, profile.skills);
  return {
    matchedSkills,
    input: {
      companyName: application.company.name,
      title: application.title,
      jobDescription: application.jobAnalysis?.rawExtractedText?.slice(0, 6_000) ?? application.companyResearch ?? null,
      matchedSkills,
      profileSummary: buildProfileContext(profile, { includeContact: false, includeCv: false }),
      cvRawText: profile.cvRawText,
      language,
    },
  };
}

export async function generateCvForApplication(applicationId: string, language: CvLanguage) {
  const application = await getApplicationContext(applicationId);
  const profile = await getProfile();
  const { matchedSkills, input } = await cvInput(application, profile, language);

  const generated = await generateTailoredCv(input);
  const usedAi = generated !== null;
  // Without AI (or if the call fails) the profile still yields a real CV. Either
  // way the content is curated before storage: only the entries and skills that
  // matter for this offer are kept, so the CV shows less and holds on one page.
  const requiredSkills = safeJsonParse<string[]>(application.jobAnalysis?.requiredSkills, []);
  const finalContent = selectRelevantCvContent(generated ?? buildCvFromProfile(profile, language), { requiredSkills });

  const cv = await prisma.generatedCv.upsert({
    where: { applicationId },
    create: {
      applicationId,
      companyId: application.companyId,
      status: "DRAFT",
      version: "v1",
      language,
      content: JSON.stringify(finalContent),
      personalizedElements: matchedSkills.join(", "),
    },
    update: {
      language,
      content: JSON.stringify(finalContent),
      personalizedElements: matchedSkills.join(", "),
      revisionHistory: application.generatedCv?.content ? JSON.stringify([application.generatedCv.content]) : undefined,
    },
  });

  await logActivity(applicationId, "CV", usedAi ? "CV généré par l'IA" : "CV généré depuis le profil (IA non configurée)");
  await awardXp(application.userId, "DOCUMENT_GENERATED", { key: `document:cv:${applicationId}` });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/cv`);
  return { cv, usedAi };
}

export async function refineCv(applicationId: string, instruction: string) {
  await assertActiveApplication(applicationId);
  const text = instruction.trim();
  if (!text) throw new Error("Écris une instruction.");
  const existing = await prisma.generatedCv.findUnique({ where: { applicationId } });
  const current = parseCvContent(existing?.content);
  if (!existing || !current) throw new Error("Génère d'abord une première version du CV.");

  const application = await getApplicationContext(applicationId);
  const profile = await getProfile();
  const { input } = await cvInput(application, profile, (existing.language as CvLanguage) ?? "FR");

  const content = await refineTailoredCv({ ...input, previousContent: current, instruction: text });
  if (!content) throw new Error("L'IA n'est pas disponible pour affiner ce CV. Configurez une clé dans Paramètres > AI.");

  const revisions = safeJsonParse<string[]>(existing.revisionHistory, []);
  if (existing.content) revisions.push(existing.content);
  const history = safeJsonParse<ChatMessage[]>(existing.chatHistory, []);
  history.push({ role: "user", content: text }, { role: "assistant", content: JSON.stringify(content) });
  const currentVersion = Number.parseInt((existing.version ?? "v1").replace(/^v/i, ""), 10);
  const nextVersion = `v${Number.isFinite(currentVersion) ? currentVersion + 1 : revisions.length + 1}`;

  const cv = await prisma.generatedCv.update({
    where: { applicationId },
    data: {
      content: JSON.stringify(content),
      version: nextVersion,
      revisionHistory: JSON.stringify(revisions.slice(-20)),
      chatHistory: JSON.stringify(history.slice(-20)),
    },
  });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/cv`);
  return cv;
}

export async function restorePreviousCv(applicationId: string) {
  await assertActiveApplication(applicationId);
  const existing = await prisma.generatedCv.findUniqueOrThrow({ where: { applicationId } });
  const revisions = safeJsonParse<string[]>(existing.revisionHistory, []);
  const previous = revisions.pop();
  if (!previous) throw new Error("Aucune version précédente disponible.");
  const cv = await prisma.generatedCv.update({
    where: { applicationId },
    data: { content: previous, version: `v${Math.max(1, revisions.length + 1)}`, revisionHistory: JSON.stringify(revisions) },
  });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/cv`);
  return cv;
}

export async function saveCvContent(applicationId: string, content: CvContent) {
  await assertActiveApplication(applicationId);
  const normalized = normalizeCvContent(content);
  await prisma.generatedCv.upsert({
    where: { applicationId },
    create: { applicationId, content: JSON.stringify(normalized), status: "DRAFT", version: "v1" },
    update: { content: JSON.stringify(normalized) },
  });
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath(`/opportunities/${applicationId}/cv`);
}

// --- CV optimization ----------------------------------------------------

export async function improveCvForApplication(applicationId: string): Promise<CvOptimizationResult | null> {
  const application = await getApplicationContext(applicationId);
  const profile = await getProfile();
  if (!profile.cvRawText) return null;

  const jobDescription =
    application.jobAnalysis?.rawExtractedText ??
    [application.jobAnalysis?.responsibilities, application.jobAnalysis?.qualifications].filter(Boolean).join("\n");

  return optimizeCvForJob({
    profileContext: buildProfileContext(profile, { includeContact: false, includeCv: false }),
    cvRawText: profile.cvRawText,
    jobDescription: jobDescription || application.title,
  });
}

// --- Interview prep -------------------------------------------------------

export async function generateInterviewPrepForApplication(applicationId: string) {
  const application = await getApplicationContext(applicationId);
  const profileSummary = await buildProfileSummary();
  const analysis = application.jobAnalysis;
  const matchInsights = analysis
    ? {
        strengths: safeJsonParse<string[]>(analysis.strengths, []),
        watchouts: safeJsonParse<string[]>(analysis.watchouts, []),
        missingSkills: safeJsonParse<string[]>(analysis.missingSkills, []),
      }
    : undefined;

  const content = await generateInterviewPrep({
    companyName: application.company.name,
    title: application.title,
    jobDescription: analysis?.rawExtractedText?.slice(0, 3000) ?? null,
    profileSummary,
    matchInsights,
  });

  if (!content) throw new Error("L'IA n'est pas disponible pour préparer cet entretien. Configurez une clé dans Paramètres > AI.");

  await prisma.application.update({ where: { id: applicationId }, data: { interviewPrepNotes: content } });
  await logActivity(applicationId, "INTERVIEW_PREP", "Préparation d'entretien générée");
  revalidatePath(`/opportunities/${applicationId}`);
  return content;
}

// --- Shared -----------------------------------------------------------

export { isAiConfigured };
