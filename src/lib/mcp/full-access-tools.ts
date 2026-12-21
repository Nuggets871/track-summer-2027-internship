import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { currentRequestUser, hasFullMcpAccess } from "@/lib/auth/request-user";
import { getProfile, type AppProfile } from "@/lib/data/profile";
import { getSettings } from "@/lib/data/settings";
import { logActivity } from "@/lib/data/activity";
import { logMcpActivity } from "@/lib/internships";
import { accountTarget, applicationTargets, trackChanges } from "@/lib/mcp/change-log";
import { safeJsonParse } from "@/lib/utils";
import { normalizeSkillList } from "@/lib/skill-normalization";
import { fitCvToOnePage, normalizeCvContent, parseCvContent } from "@/lib/cv-content";
import { DOCUMENT_CATEGORIES, readDocumentCategory, storeApplicationDocument } from "@/lib/document-storage";
import { updateProfile, saveReferenceCoverLetterText, clearReferenceCoverLetter, type ProfileInput } from "@/lib/actions/profile";
import { updateSettings } from "@/lib/actions/settings";
import { deleteApplication, restoreApplication, updateApplication, type ApplicationUpdateInput } from "@/lib/actions/applications";
import { saveCoverLetterContent, saveCvContent } from "@/lib/actions/ai-actions";
import { recalculateJobMatch } from "@/lib/actions/job-import";
import { deleteApplicationDocument } from "@/lib/actions/documents";
import { saveSpontaneousReference } from "@/lib/actions/document-models";

/**
 * The editing tools of an assistant its owner raised to full access (Agent IA
 * > Connexions). With them the assistant runs the search with its own AI:
 * it edits the profile, the applications and the documents, writes the CV and
 * the letter itself, and records its own compatibility estimate.
 *
 * Each one goes through the same actions as the interface, so the checks,
 * the timeline and the account scoping stay identical. Each one also checks
 * the access again: the server only lists them for a full connection, and
 * this second check keeps a tool unusable if it were ever listed by mistake.
 *
 * Out of reach on purpose, whatever the access: the sign-in email and the
 * password, the AI key, the account's deletion, the permanent purge of an
 * application, and the connections themselves (an assistant never raises its
 * own access).
 */

const iso = (value: Date | null | undefined): string | null => value?.toISOString() ?? null;

function assertFullAccess() {
  if (!hasFullMcpAccess()) {
    throw new Error("Cette connexion a l'accès standard. Son propriétaire peut lui donner l'accès complet dans Agent IA > Connexions.");
  }
}

async function assertOwnedApplication(applicationId: string) {
  const { id: userId } = await requireUser();
  const found = await prisma.application.findFirst({ where: { id: applicationId, userId, deletedAt: null }, select: { id: true } });
  if (!found) throw new Error(`Candidature introuvable : ${applicationId}`);
}

// --- Profile ----------------------------------------------------------------

/** The stored profile in the shape updateProfile takes, to merge a patch on. */
function profileAsInput(profile: AppProfile): ProfileInput {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    phone: profile.phone,
    location: profile.location,
    headline: profile.headline,
    summary: profile.summary,
    linkedinUrl: profile.linkedinUrl,
    githubUrl: profile.githubUrl,
    portfolioUrl: profile.portfolioUrl,
    educationLevel: profile.educationLevel,
    fieldOfStudy: profile.fieldOfStudy,
    graduationYear: profile.graduationYear,
    yearsOfExperience: profile.yearsOfExperience,
    experiences: profile.experiences,
    educationHistory: profile.educationHistory,
    projects: profile.projects,
    skills: profile.skills,
    languages: profile.languages,
    workAuthorization: profile.workAuthorization,
    availabilityNote: profile.availabilityNote,
    availabilityStart: profile.availabilityStart,
    availabilityEnd: profile.availabilityEnd,
    minDurationWeeks: profile.minDurationWeeks,
    maxDurationWeeks: profile.maxDurationWeeks,
  } as ProfileInput;
}

export type ProfilePatch = Partial<Omit<ProfileInput, "email">> & {
  addSkills?: string[];
  removeSkills?: string[];
};

/**
 * Changes only the fields given: a field left out keeps its value, a list
 * given (experiences, education, projects, languages, skills) replaces the
 * stored one. addSkills and removeSkills touch the skills without resending
 * them all. The email never changes here: it is the sign-in identifier.
 */
export async function updateCandidateProfileTool(patch: ProfilePatch) {
  assertFullAccess();
  const { addSkills, removeSkills, ...fields } = patch;
  delete (fields as { email?: unknown }).email;
  const current = profileAsInput(await getProfile());
  const merged: ProfileInput = { ...current, ...fields };

  if (addSkills?.length || removeSkills?.length) {
    const removed = new Set((removeSkills ?? []).map((skill) => skill.trim().toLowerCase()));
    merged.skills = normalizeSkillList([...(merged.skills ?? []), ...(addSkills ?? [])]).filter((skill) => !removed.has(skill.toLowerCase()));
  }

  await trackChanges("updateCandidateProfile", [accountTarget("user")], () => updateProfile(merged));
  const changed = [...Object.keys(fields), ...(addSkills?.length ? ["addSkills"] : []), ...(removeSkills?.length ? ["removeSkills"] : [])];
  await logMcpActivity("updateCandidateProfile", { detail: JSON.stringify({ changed }) });
  const profile = await getProfile();
  return {
    changed,
    profile: {
      ...profileAsInput(profile),
      availabilityStart: iso(profile.availabilityStart),
      availabilityEnd: iso(profile.availabilityEnd),
      updatedAt: iso(profile.updatedAt),
    },
  };
}

/** Replaces the reference cover letter, or clears it with an empty text. */
export async function setReferenceCoverLetterTool(text: string) {
  assertFullAccess();
  await trackChanges("setReferenceCoverLetter", [accountTarget("user")], async () => {
    if (text.trim()) await saveReferenceCoverLetterText(text);
    else await clearReferenceCoverLetter();
  });
  await logMcpActivity("setReferenceCoverLetter", { detail: JSON.stringify({ cleared: !text.trim(), length: text.trim().length }) });
  return { saved: Boolean(text.trim()), length: text.trim().length };
}

/** Replaces the example spontaneous email, or clears it with an empty text. */
export async function setSpontaneousMessageReferenceTool(text: string) {
  assertFullAccess();
  await trackChanges("setSpontaneousMessageReference", [accountTarget("user")], () => saveSpontaneousReference(text));
  await logMcpActivity("setSpontaneousMessageReference", { detail: JSON.stringify({ cleared: !text.trim(), length: text.trim().length }) });
  return { saved: Boolean(text.trim()), length: text.trim().length };
}

// --- Search preferences ---------------------------------------------------------

export type SearchPreferencesPatch = {
  preferredCountries?: string[];
  preferredSectors?: string[];
  searchPeriodStart?: string | null;
  searchPeriodEnd?: string | null;
  followUpRuleDays?: number;
  staleOpportunityDays?: number;
  deadlineWarningDays?: number;
};

export async function updateSearchPreferencesTool(patch: SearchPreferencesPatch) {
  assertFullAccess();
  // Dates arrive as ISO strings: the action's schema coerces them.
  await trackChanges("updateSearchPreferences", [accountTarget("setting")], () => updateSettings(patch as Parameters<typeof updateSettings>[0]));
  await logMcpActivity("updateSearchPreferences", { detail: JSON.stringify({ changed: Object.keys(patch) }) });
  const settings = await getSettings();
  return {
    preferredCountries: settings.preferredCountries,
    preferredSectors: settings.preferredSectors,
    searchPeriodStart: iso(settings.searchPeriodStart),
    searchPeriodEnd: iso(settings.searchPeriodEnd),
    followUpRuleDays: settings.followUpRuleDays,
    staleOpportunityDays: settings.staleOpportunityDays,
    deadlineWarningDays: settings.deadlineWarningDays,
  };
}

// --- Applications ---------------------------------------------------------------

/** Dates arrive as ISO strings: updateApplication's schema coerces them. */
export type ApplicationFieldsPatch = { [Field in keyof Omit<ApplicationUpdateInput, "statusId">]?: ApplicationUpdateInput[Field] | string };

export async function updateApplicationTool(applicationId: string, fields: ApplicationFieldsPatch) {
  assertFullAccess();
  await assertOwnedApplication(applicationId);
  await trackChanges("updateApplication", applicationTargets(applicationId), () => updateApplication(applicationId, fields as ApplicationUpdateInput));
  await logActivity(applicationId, "NOTE", `Modifiée par ${assistantName()} : ${Object.keys(fields).join(", ")}`);
  await logMcpActivity("updateApplication", { detail: JSON.stringify({ applicationId, changed: Object.keys(fields) }) });
  return { id: applicationId, changed: Object.keys(fields) };
}

/** To the bin, where the person can restore it for 30 days. Never a purge. */
export async function deleteApplicationTool(applicationId: string) {
  assertFullAccess();
  await assertOwnedApplication(applicationId);
  await trackChanges("deleteApplication", applicationTargets(applicationId), () => deleteApplication(applicationId));
  await logMcpActivity("deleteApplication", { detail: JSON.stringify({ applicationId }) });
  return { id: applicationId, status: "IN_BIN" as const };
}

export async function restoreApplicationTool(applicationId: string) {
  assertFullAccess();
  await trackChanges("restoreApplication", applicationTargets(applicationId), () => restoreApplication(applicationId));
  await logMcpActivity("restoreApplication", { detail: JSON.stringify({ applicationId }) });
  return { id: applicationId, status: "RESTORED" as const };
}

// --- Writing with the assistant's own AI ---------------------------------------------

/**
 * What an assistant needs to write the CV and the letter itself: the offer,
 * the candidate's own CV text and reference letter (their voice), and the
 * current drafts, so it edits rather than starts over.
 */
export async function getDraftingContextTool(applicationId: string) {
  assertFullAccess();
  const { id: userId } = await requireUser();
  const [application, profile] = await Promise.all([
    prisma.application.findFirst({
      where: { id: applicationId, userId, deletedAt: null },
      include: { company: true, jobAnalysis: true, coverLetter: true, generatedCv: true },
    }),
    getProfile(),
  ]);
  if (!application) throw new Error(`Candidature introuvable : ${applicationId}`);
  await logMcpActivity("getDraftingContext", { detail: JSON.stringify({ applicationId }) });
  const analysis = application.jobAnalysis;
  return {
    application: { id: application.id, title: application.title, company: application.company.name, url: application.jobUrl, type: application.applicationType, notes: application.notes },
    offer: analysis
      ? {
          description: analysis.rawExtractedText,
          responsibilities: analysis.responsibilities,
          qualifications: analysis.qualifications,
          requiredSkills: safeJsonParse<string[]>(analysis.requiredSkills, []),
          requiredLanguages: safeJsonParse<string[]>(analysis.requiredLanguages, []),
        }
      : null,
    candidateCvText: profile.cvRawText,
    referenceCoverLetter: profile.coverLetterReference,
    currentCoverLetter: application.coverLetter?.content ?? null,
    currentCv: parseCvContent(application.generatedCv?.content),
    cvFormat:
      "CV : { headline, summary, sections: [{ id, title, entries: [{ id, heading, meta, bullets: string[], tags: string[] }] }] }. Une page tient en 450 mots environ.",
  };
}

/** Saves a cover letter written by the assistant, the previous text kept in the history. */
export async function saveCoverLetterTool(applicationId: string, content: string, language?: "FR" | "EN") {
  assertFullAccess();
  await assertOwnedApplication(applicationId);
  const existing = await prisma.coverLetter.findUnique({ where: { applicationId }, select: { content: true, revisionHistory: true } });
  await trackChanges("saveCoverLetter", applicationTargets(applicationId, ["application", "coverLetter"]), async () => {
    await saveCoverLetterContent(applicationId, content);
    await prisma.coverLetter.update({
      where: { applicationId },
      data: {
        ...(language ? { language } : {}),
        ...(existing?.content ? { revisionHistory: JSON.stringify([...safeJsonParse<unknown[]>(existing.revisionHistory, []), { content: existing.content, savedAt: new Date().toISOString() }].slice(-10)) } : {}),
      },
    });
  });
  await logActivity(applicationId, "NOTE", `Lettre de motivation écrite par ${assistantName()}`);
  await logMcpActivity("saveCoverLetter", { detail: JSON.stringify({ applicationId, length: content.length }) });
  return {
    id: applicationId,
    length: content.length,
    downloadPdf: `/api/cover-letter/${applicationId}/pdf`,
    downloadDocx: `/api/cover-letter/${applicationId}/docx`,
  };
}

/** Saves a CV written by the assistant, in the app's structured shape. */
export async function saveCvTool(applicationId: string, content: unknown, options: { language?: "FR" | "EN"; fitToOnePage?: boolean }) {
  assertFullAccess();
  await assertOwnedApplication(applicationId);
  let normalized = normalizeCvContent(content);
  if (options.fitToOnePage) normalized = fitCvToOnePage(normalized);
  await trackChanges("saveCv", applicationTargets(applicationId, ["application", "generatedCv"]), async () => {
    await saveCvContent(applicationId, normalized);
    if (options.language) await prisma.generatedCv.update({ where: { applicationId }, data: { language: options.language } });
  });
  await logActivity(applicationId, "NOTE", `CV adapté écrit par ${assistantName()}`);
  await logMcpActivity("saveCv", { detail: JSON.stringify({ applicationId, sections: normalized.sections.length }) });
  return {
    id: applicationId,
    sections: normalized.sections.map((section) => ({ title: section.title, entries: section.entries.length })),
    downloadPdf: `/api/cv/${applicationId}/pdf`,
    downloadDocx: `/api/cv/${applicationId}/docx`,
  };
}

// --- Compatibility -------------------------------------------------------------------

export type AssistantCompatibility = {
  matchScore: number;
  eligibilityStatus: "LIKELY_ELIGIBLE" | "POSSIBLY_NOT_ELIGIBLE" | "UNCLEAR";
  recommendation: string;
  strengths?: string[];
  watchouts?: string[];
  missingSkills?: string[];
  eligibilityNotes?: string[];
  requiredSkills?: string[];
  requiredLanguages?: string[];
  factors?: { key: string; label: string; value: number; weight: number }[];
  offerText?: string;
};

/**
 * Records the assistant's own compatibility estimate, shown in the
 * Compatibilité card like the app's. The offer text and the requirements are
 * kept when the assistant does not resend them.
 */
export async function saveCompatibilityTool(applicationId: string, estimate: AssistantCompatibility) {
  assertFullAccess();
  await assertOwnedApplication(applicationId);
  const profile = await getProfile();
  const factors = (estimate.factors ?? []).map((factor) => ({ ...factor, contribution: (factor.value * factor.weight) / 100 }));
  const fields = {
    extractionMethod: "ASSISTANT",
    matchScore: Math.round(Math.min(100, Math.max(0, estimate.matchScore))),
    matchBreakdown: JSON.stringify(factors),
    strengths: JSON.stringify(estimate.strengths ?? []),
    watchouts: JSON.stringify(estimate.watchouts ?? []),
    missingSkills: JSON.stringify(estimate.missingSkills ?? []),
    recommendation: estimate.recommendation,
    eligibilityStatus: estimate.eligibilityStatus,
    eligibilityNotes: JSON.stringify(estimate.eligibilityNotes ?? []),
    analyzedAt: new Date(),
    profileUpdatedAtSnapshot: profile.updatedAt,
    ...(estimate.requiredSkills ? { requiredSkills: JSON.stringify(normalizeSkillList(estimate.requiredSkills)) } : {}),
    ...(estimate.requiredLanguages ? { requiredLanguages: JSON.stringify(estimate.requiredLanguages) } : {}),
    ...(estimate.offerText ? { rawExtractedText: estimate.offerText.slice(0, 8000) } : {}),
  };
  await trackChanges("saveCompatibility", applicationTargets(applicationId, ["jobAnalysis"]), () =>
    prisma.jobAnalysis.upsert({ where: { applicationId }, create: { applicationId, ...fields }, update: fields }),
  );
  await logActivity(applicationId, "NOTE", `Compatibilité estimée par ${assistantName()} : ${fields.matchScore} %`);
  await logMcpActivity("saveCompatibility", { detail: JSON.stringify({ applicationId, matchScore: fields.matchScore }) });
  revalidatePath("/", "layout");
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath("/opportunities");
  return { id: applicationId, matchScore: fields.matchScore, eligibilityStatus: fields.eligibilityStatus };
}

/** The app's own score, computed by its rules from the stored requirements: no AI. */
export async function recalculateCompatibilityTool(applicationId: string) {
  assertFullAccess();
  await assertOwnedApplication(applicationId);
  const existing = await prisma.jobAnalysis.findUnique({ where: { applicationId }, select: { id: true } });
  if (!existing) throw new Error("Aucune analyse à recalculer : enregistre d'abord une compatibilité avec saveCompatibility.");
  const { match, eligibility } = await trackChanges("recalculateCompatibility", applicationTargets(applicationId, ["jobAnalysis"]), () => recalculateJobMatch(applicationId));
  await logMcpActivity("recalculateCompatibility", { detail: JSON.stringify({ applicationId, matchScore: match.total }) });
  return { id: applicationId, matchScore: match.total, factors: match.factors, eligibilityStatus: eligibility.status, recommendation: match.recommendation };
}

// --- Documents -------------------------------------------------------------------------

export async function listDocumentsTool(applicationId?: string) {
  assertFullAccess();
  const { id: userId } = await requireUser();
  const documents = await prisma.document.findMany({
    where: { userId, ...(applicationId ? { applicationId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, name: true, category: true, mimeType: true, fileSize: true, applicationId: true, createdAt: true },
  });
  await logMcpActivity("listDocuments", { listed: documents.length });
  return documents.map((document) => ({ ...document, createdAt: iso(document.createdAt), url: `/api/documents/${document.id}` }));
}

/** Largest file an assistant may send through the MCP call, decoded. */
export const MAX_MCP_DOCUMENT_BYTES = 5 * 1024 * 1024;

export async function uploadDocumentTool(input: {
  applicationId: string;
  fileName: string;
  category: string;
  text?: string;
  base64?: string;
  mimeType?: string;
}) {
  assertFullAccess();
  if (!input.text && !input.base64) throw new Error("Donne le contenu du fichier : text pour un texte, base64 pour un fichier binaire.");
  const bytes = input.base64 ? Buffer.from(input.base64, "base64") : Buffer.from(input.text ?? "", "utf8");
  if (bytes.length > MAX_MCP_DOCUMENT_BYTES) throw new Error("Fichier trop volumineux pour un envoi par l'assistant (5 Mo maximum).");
  const document = await trackChanges(
    "uploadDocument",
    [],
    () =>
      storeApplicationDocument({
        applicationId: input.applicationId,
        fileName: input.fileName,
        category: readDocumentCategory(input.category),
        bytes,
        mimeType: input.mimeType ?? (input.text ? "text/plain" : null),
      }),
    { created: (stored) => [{ model: "document", keyValue: stored.id }] },
  );
  revalidatePath(`/opportunities/${input.applicationId}`);
  await logMcpActivity("uploadDocument", { detail: JSON.stringify({ applicationId: input.applicationId, documentId: document.id }) });
  return { id: document.id, name: document.name, url: `/api/documents/${document.id}` };
}

export async function deleteDocumentTool(documentId: string) {
  assertFullAccess();
  const { id: userId } = await requireUser();
  const found = await prisma.document.findFirst({ where: { id: documentId, userId }, select: { id: true } });
  if (!found) throw new Error(`Document introuvable : ${documentId}`);
  // Only the row goes: the file stays on disk, so the history can bring the
  // document back.
  await trackChanges("deleteDocument", [{ model: "document", keyValue: documentId }], () => deleteApplicationDocument(documentId));
  await logMcpActivity("deleteDocument", { detail: JSON.stringify({ documentId }) });
  return { id: documentId, deleted: true };
}

export { DOCUMENT_CATEGORIES };

function assistantName(): string {
  return currentRequestUser()?.mcpConnection?.name ?? "l'assistant";
}
