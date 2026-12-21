import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { getProfile } from "@/lib/data/profile";
import { ensureApplicationPipelineStages } from "@/lib/data/pipeline-stages";
import { logActivity } from "@/lib/data/activity";
import { clamp, daysUntil, safeJsonParse } from "@/lib/utils";
import { getSettings } from "@/lib/data/settings";
import { hasFullMcpAccess } from "@/lib/auth/request-user";
import { SENT_OR_LATER_STAGE_KEYS, TERMINAL_STAGE_KEYS } from "@/lib/constants";
import { logMcpActivity } from "@/lib/internships";
import { applicationTargets, trackChanges } from "@/lib/mcp/change-log";
import { generateCoverLetterForApplication, generateCvForApplication, generateCvFromTemplate, generateSpontaneousMessage } from "@/lib/actions/ai-actions";
import { markApplicationAsSent, updateApplicationStatus } from "@/lib/actions/applications";
import { convertLead, discardLead } from "@/lib/actions/leads";
import type { CoverLetterLanguage, CoverLetterTone } from "@/lib/ai/prompts/cover-letter";
import type { CvLanguage } from "@/lib/ai/prompts/cv-generation";

/**
 * MCP tools that let an agent drive the "Postuler → Suivre" half of the app
 * without touching the database directly: read one opportunity in full (ready
 * to fill an external application form), move it through the pipeline, record
 * notes, and trigger the app's own cover-letter / tailored-CV generation.
 *
 * Everything is thin glue over the existing business logic - status changes go
 * through the same `markApplicationAsSent`/`updateApplicationStatus` actions as
 * the UI, and generation reuses `generateCoverLetterForApplication` /
 * `generateCvForApplication`, so the timeline, follow-up scheduling and AI
 * prompts stay identical.
 */

const iso = (value: Date | null | undefined): string | null => value?.toISOString() ?? null;

export type ApplicationListFilters = {
  query?: string | null;
  status?: string | null;
  hasCoverLetter?: boolean | null;
  hasCv?: boolean | null;
  limit?: number | null;
};

export type ApplicationListEntry = {
  id: string;
  company: string;
  title: string;
  url: string | null;
  statusKey: string;
  statusLabel: string;
  applicationType: string;
  source: string | null;
  country: string | null;
  city: string | null;
  appliedAt: string | null;
  deadline: string | null;
  nextAction: string | null;
  nextActionDate: string | null;
  matchScore: number | null;
  hasCoverLetter: boolean;
  hasCv: boolean;
};

/**
 * Lists tracked opportunities (not the inbox) with the fields an agent needs to
 * pick work: the status **key** (stable, unlike the label), whether documents
 * already exist, and the match score. Filters are case-insensitive.
 */
export async function listApplications(filters: ApplicationListFilters = {}): Promise<ApplicationListEntry[]> {
  const requestedLimit = filters.limit ?? 50;
  const limit = clamp(Number.isFinite(requestedLimit) ? Math.trunc(requestedLimit as number) : 50, 1, 200);
  const query = filters.query?.trim().toLowerCase();
  const status = filters.status?.trim().toLowerCase();

  const { id: userId } = await requireUser();
  const rows = await prisma.application.findMany({
    where: { userId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      jobUrl: true,
      applicationType: true,
      source: true,
      appliedAt: true,
      deadline: true,
      nextAction: true,
      nextActionDate: true,
      company: { select: { name: true } },
      country: { select: { name: true } },
      city: { select: { name: true } },
      status: { select: { key: true, label: true } },
      coverLetter: { select: { id: true } },
      generatedCv: { select: { id: true } },
      jobAnalysis: { select: { matchScore: true } },
    },
  });

  const items: ApplicationListEntry[] = rows.map((row) => ({
    id: row.id,
    company: row.company.name,
    title: row.title,
    url: row.jobUrl,
    statusKey: row.status.key,
    statusLabel: row.status.label,
    applicationType: row.applicationType,
    source: row.source,
    country: row.country?.name ?? null,
    city: row.city?.name ?? null,
    appliedAt: iso(row.appliedAt),
    deadline: iso(row.deadline),
    nextAction: row.nextAction,
    nextActionDate: iso(row.nextActionDate),
    matchScore: row.jobAnalysis?.matchScore ?? null,
    hasCoverLetter: Boolean(row.coverLetter),
    hasCv: Boolean(row.generatedCv),
  }));

  const filtered = items
    .filter((item) => !query || item.company.toLowerCase().includes(query) || item.title.toLowerCase().includes(query))
    .filter((item) => !status || item.statusKey.toLowerCase() === status || item.statusLabel.toLowerCase().includes(status))
    .filter((item) => filters.hasCoverLetter == null || item.hasCoverLetter === filters.hasCoverLetter)
    .filter((item) => filters.hasCv == null || item.hasCv === filters.hasCv)
    .slice(0, limit);

  await logMcpActivity("listApplications", { listed: filtered.length });
  return filtered;
}

export type ApplicationPack = Awaited<ReturnType<typeof buildApplicationPack>>;

/**
 * Everything needed to fill one external application form and to attach the
 * generated documents: the opportunity, its analysis, the candidate's contact
 * block, and stable download paths for the tailored CV and cover letter.
 *
 * The paths are app-relative (`/api/cv/<id>/pdf`); prepend the deployment host
 * to fetch them.
 */
export async function buildApplicationPack(applicationId: string) {
  const { id: userId } = await requireUser();
  const [application, profile] = await Promise.all([
    prisma.application.findFirst({
      where: { id: applicationId, userId },
      include: {
        company: true,
        country: true,
        city: true,
        status: true,
        jobAnalysis: true,
        coverLetter: true,
        generatedCv: true,
        documents: { orderBy: { createdAt: "desc" } },
      },
    }),
    getProfile(),
  ]);

  if (!application) throw new Error(`Candidature introuvable : ${applicationId}`);

  const analysis = application.jobAnalysis;
  const coverLetter = application.coverLetter;
  const cv = application.generatedCv;

  return {
    application: {
      id: application.id,
      title: application.title,
      targetRole: application.targetRole,
      company: application.company.name,
      url: application.jobUrl,
      statusKey: application.status.key,
      statusLabel: application.status.label,
      applicationType: application.applicationType,
      outreachChannel: application.outreachChannel,
      recipientName: application.recipientName,
      recipientValue: application.recipientValue,
      source: application.source,
      country: application.country?.name ?? null,
      city: application.city?.name ?? null,
      remotePossible: application.remotePossible,
      discoveredAt: iso(application.discoveredAt),
      appliedAt: iso(application.appliedAt),
      deadline: iso(application.deadline),
      nextAction: application.nextAction,
      nextActionDate: iso(application.nextActionDate),
      notes: application.notes,
      companyResearch: application.companyResearch,
    },
    job: analysis
      ? {
          matchScore: analysis.matchScore,
          eligibilityStatus: analysis.eligibilityStatus,
          eligibilityNotes: safeJsonParse<string[]>(analysis.eligibilityNotes, []),
          strengths: safeJsonParse<string[]>(analysis.strengths, []),
          watchouts: safeJsonParse<string[]>(analysis.watchouts, []),
          missingSkills: safeJsonParse<string[]>(analysis.missingSkills, []),
          requiredSkills: safeJsonParse<string[]>(analysis.requiredSkills, []),
          requiredLanguages: safeJsonParse<string[]>(analysis.requiredLanguages, []),
          requiredEducationLevel: analysis.requiredEducationLevel,
          requiredExperienceYears: analysis.requiredExperienceYears,
          recommendation: analysis.recommendation,
          description: analysis.rawExtractedText?.slice(0, 8_000) ?? null,
        }
      : null,
    candidate: {
      firstName: profile.firstName,
      lastName: profile.lastName,
      fullName: [profile.firstName, profile.lastName].filter(Boolean).join(" ") || null,
      email: profile.email,
      phone: profile.phone,
      location: profile.location,
      headline: profile.headline,
      linkedinUrl: profile.linkedinUrl,
      githubUrl: profile.githubUrl,
      portfolioUrl: profile.portfolioUrl,
      educationLevel: profile.educationLevel,
      fieldOfStudy: profile.fieldOfStudy,
      graduationYear: profile.graduationYear,
      yearsOfExperience: profile.yearsOfExperience,
      skills: profile.skills,
      languages: profile.languages,
      workAuthorization: profile.workAuthorization,
      availabilityNote: profile.availabilityNote,
      availabilityStart: iso(profile.availabilityStart),
      availabilityEnd: iso(profile.availabilityEnd),
      minDurationWeeks: profile.minDurationWeeks,
      maxDurationWeeks: profile.maxDurationWeeks,
    },
    coverLetter: coverLetter
      ? {
          exists: true,
          status: coverLetter.status,
          version: coverLetter.version,
          language: coverLetter.language,
          content: coverLetter.content,
          downloadPdf: `/api/cover-letter/${application.id}/pdf`,
          downloadDocx: `/api/cover-letter/${application.id}/docx`,
        }
      : { exists: false },
    cv: cv
      ? {
          exists: true,
          status: cv.status,
          version: cv.version,
          language: cv.language,
          downloadPdf: `/api/cv/${application.id}/pdf`,
          downloadDocx: `/api/cv/${application.id}/docx`,
        }
      : { exists: false },
    documents: application.documents.map((document) => ({
      id: document.id,
      name: document.name,
      category: document.category,
      mimeType: document.mimeType,
      url: `/api/documents/${document.id}`,
    })),
  };
}

export type PipelineStageOption = { key: string; label: string };

/** The pipeline stages the agent may move an opportunity to. */
export async function listPipelineStages(): Promise<PipelineStageOption[]> {
  const stages = await ensureApplicationPipelineStages();
  return stages.map((stage) => ({ key: stage.key, label: stage.label }));
}

/**
 * Resolves a status given either its stable key ("APPLIED") or its French label
 * ("Envoyée"), case-insensitively - so an agent can use whichever it has.
 */
async function resolveStage(raw: string) {
  const stages = await ensureApplicationPipelineStages();
  const needle = raw.trim().toLowerCase();
  const stage = stages.find((candidate) => candidate.key.toLowerCase() === needle || candidate.label.toLowerCase() === needle);
  if (!stage) {
    throw new Error(
      `Statut inconnu : "${raw}". Valeurs possibles : ${stages.map((s) => `${s.key} (${s.label})`).join(", ")}.`,
    );
  }
  return stage;
}

/** Moves an opportunity to another pipeline stage by key or label. */
export async function setApplicationStatus(applicationId: string, status: string) {
  const stage = await resolveStage(status);
  await trackChanges("setApplicationStatus", applicationTargets(applicationId), () => updateApplicationStatus(applicationId, stage.id));
  await logMcpActivity("setApplicationStatus", { detail: JSON.stringify({ applicationId, status: stage.key }) });
  return { id: applicationId, statusKey: stage.key, statusLabel: stage.label };
}

/**
 * Marks an opportunity as "Envoyée": stamps appliedAt, schedules the follow-up
 * from the `followUpRuleDays` setting and records the activity - the exact same
 * path as the UI's one-click shortcut.
 */
export async function markSent(applicationId: string) {
  await trackChanges("markSent", applicationTargets(applicationId), () => markApplicationAsSent(applicationId));
  const { id: userId } = await requireUser();
  const application = await prisma.application.findFirstOrThrow({
    where: { id: applicationId, userId },
    select: { status: { select: { key: true, label: true } }, appliedAt: true, followUpAt: true, nextAction: true, nextActionDate: true },
  });
  await logMcpActivity("markSent", { detail: JSON.stringify({ applicationId }) });
  return {
    id: applicationId,
    statusKey: application.status.key,
    statusLabel: application.status.label,
    appliedAt: iso(application.appliedAt),
    followUpAt: iso(application.followUpAt),
    nextAction: application.nextAction,
    nextActionDate: iso(application.nextActionDate),
  };
}

export type ApplicationNoteInput = {
  note: string;
  nextAction?: string | null;
  nextActionDate?: string | null;
};

/** Appends a note to an opportunity's free-text notes and updates the next action. */
export async function appendNote(applicationId: string, input: ApplicationNoteInput) {
  const note = input.note.trim();
  if (!note) throw new Error("Note vide.");

  const { id: userId } = await requireUser();
  const existing = await prisma.application.findFirstOrThrow({
    where: { id: applicationId, userId },
    select: { notes: true },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const merged = [existing.notes?.trim(), `[${stamp}] ${note}`].filter(Boolean).join("\n\n");

  await trackChanges("appendNote", applicationTargets(applicationId), () => prisma.application.update({
    where: { id: applicationId },
    data: {
      notes: merged,
      ...(input.nextAction !== undefined ? { nextAction: input.nextAction?.trim() || null } : {}),
      ...(input.nextActionDate !== undefined
        ? { nextActionDate: input.nextActionDate ? new Date(input.nextActionDate) : null }
        : {}),
      lastInteractionAt: new Date(),
    },
  }));

  await logActivity(applicationId, "NOTE", note.slice(0, 280));
  revalidatePath(`/opportunities/${applicationId}`);
  revalidatePath("/opportunities");
  await logMcpActivity("appendNote", { detail: JSON.stringify({ applicationId }) });
  return { id: applicationId, notes: merged };
}

/** Generates (or regenerates) the cover letter for one opportunity via the app's AI. */
export async function generateCoverLetterTool(
  applicationId: string,
  tone: CoverLetterTone,
  language: CoverLetterLanguage,
) {
  const { letter, usedAi } = await trackChanges("generateCoverLetter", applicationTargets(applicationId, ["application", "coverLetter"]), () =>
    generateCoverLetterForApplication(applicationId, tone, language),
  );
  await logMcpActivity("generateCoverLetter", { detail: JSON.stringify({ applicationId, tone, language, usedAi }) });
  return {
    id: applicationId,
    usedAi,
    tone,
    language,
    version: letter.version,
    status: letter.status,
    content: letter.content,
    downloadPdf: `/api/cover-letter/${applicationId}/pdf`,
    downloadDocx: `/api/cover-letter/${applicationId}/docx`,
  };
}

/** Generates (or regenerates) the opportunity-tailored CV via the app's AI. */
export async function generateCvTool(applicationId: string, language: CvLanguage) {
  const { cv, usedAi } = await trackChanges("generateCv", applicationTargets(applicationId, ["application", "generatedCv"]), () =>
    generateCvForApplication(applicationId, language),
  );
  await logMcpActivity("generateCv", { detail: JSON.stringify({ applicationId, language, usedAi }) });
  return {
    id: applicationId,
    usedAi,
    language,
    version: cv.version,
    status: cv.status,
    downloadPdf: `/api/cv/${applicationId}/pdf`,
    downloadDocx: `/api/cv/${applicationId}/docx`,
  };
}

/**
 * The candidate profile as an external form needs it: contact block, links,
 * education, languages and availability. Never includes the reference letter
 * or the raw CV text.
 */
export async function getCandidateProfile() {
  const profile = await getProfile();
  const settings = await prisma.setting.findUnique({ where: { id: "singleton" } });
  await logMcpActivity("getCandidateProfile", {});
  return {
    fullName: [profile.firstName, profile.lastName].filter(Boolean).join(" ") || null,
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
    educationHistory: profile.educationHistory,
    experiences: profile.experiences,
    projects: profile.projects,
    skills: profile.skills,
    languages: profile.languages,
    workAuthorization: profile.workAuthorization,
    availabilityNote: profile.availabilityNote,
    availabilityStart: iso(profile.availabilityStart),
    availabilityEnd: iso(profile.availabilityEnd),
    minDurationWeeks: profile.minDurationWeeks,
    maxDurationWeeks: profile.maxDurationWeeks,
    preferredCurrencies: safeJsonParse<string[]>(settings?.preferredCurrencies ?? null, []),
  };
}

/** Converts a staged Pistes lead into a tracked opportunity; returns its new id. */
export async function convertLeadTool(leadId: string) {
  const applicationId = await trackChanges("convertLead", [{ model: "lead", keyValue: leadId }], () => convertLead(leadId), {
    created: (createdId) => applicationTargets(createdId),
  });
  await logMcpActivity("convertLead", { detail: JSON.stringify({ leadId, applicationId }) });
  return { leadId, applicationId };
}

/** Discards a staged Pistes lead without turning it into an opportunity. */
export async function discardLeadTool(leadId: string) {
  await trackChanges("discardLead", [{ model: "lead", keyValue: leadId }], () => discardLead(leadId));
  await logMcpActivity("discardLead", { detail: JSON.stringify({ leadId }) });
  return { leadId, status: "DISCARDED" as const };
}

// --- Document models -----------------------------------------------------------

/**
 * Which models the documents are written from: the reference cover letter,
 * the spontaneous email and the Word CV. A standard connection learns only
 * whether each exists; their texts are the candidate's own writing, so only
 * a full connection reads them.
 */
export async function getDocumentModels() {
  const profile = await getProfile();
  const fullAccess = hasFullMcpAccess();
  const template = profile.cvTemplateDocumentId
    ? await prisma.document.findFirst({ where: { id: profile.cvTemplateDocumentId, userId: profile.id }, select: { id: true, name: true } })
    : null;
  await logMcpActivity("getDocumentModels", {});
  const text = (value: string | null) => ({
    present: Boolean(value?.trim()),
    length: value?.trim().length ?? 0,
    ...(fullAccess ? { text: value?.trim() || null } : {}),
  });
  return {
    referenceCoverLetter: text(profile.coverLetterReference),
    spontaneousMessage: text(profile.spontaneousMessageReference),
    cvTemplate: template ? { present: true, name: template.name } : { present: false },
    usage:
      "La lettre de référence guide generateCoverLetter, le mail modèle guide generateSpontaneousMessage, le CV Word modèle sert à adaptCvToTemplate. Ils se gèrent dans Documents > Modèles.",
  };
}

/** Writes the first message of a spontaneous application with the app's AI,
 * in the tone and length of the candidate's own email when there is one. */
export async function generateSpontaneousMessageTool(applicationId: string) {
  const message = await trackChanges("generateSpontaneousMessage", applicationTargets(applicationId), () => generateSpontaneousMessage(applicationId));
  await logMcpActivity("generateSpontaneousMessage", { detail: JSON.stringify({ applicationId }) });
  const profile = await getProfile();
  return { id: applicationId, message, usedModel: Boolean(profile.spontaneousMessageReference?.trim()) };
}

/** Adapts the candidate's Word CV to one offer with the app's AI: the layout
 * stays as it is, only the text of its lines changes. */
export async function adaptCvToTemplateTool(applicationId: string, language: CvLanguage) {
  const { changed } = await trackChanges("adaptCvToTemplate", applicationTargets(applicationId, ["generatedCv"]), () => generateCvFromTemplate(applicationId, language));
  await logMcpActivity("adaptCvToTemplate", { detail: JSON.stringify({ applicationId, language, changed }) });
  return { id: applicationId, language, changedLines: changed, downloadDocx: `/api/cv/${applicationId}/docx?model=1` };
}

// --- Today's agenda --------------------------------------------------------------

export type AgendaKind = "deadline" | "nextAction" | "followUp" | "readyToSend" | "stale";

const AGENDA_ORDER: AgendaKind[] = ["deadline", "nextAction", "followUp", "readyToSend", "stale"];
const MAX_AGENDA_ITEMS = 30;

/**
 * What to do today, most pressing first: deadlines near for an application
 * not sent yet, next actions due, follow-ups due, applications whose letter
 * and CV are ready but not sent, and sent ones silent for too long. Each item
 * names its application, so the assistant can act on it.
 */
export async function getTodayAgenda() {
  const { id: userId } = await requireUser();
  const settings = await getSettings();
  const [applications, leadsToSort] = await Promise.all([
    prisma.application.findMany({
      where: { userId, deletedAt: null, status: { key: { notIn: TERMINAL_STAGE_KEYS } } },
      select: {
        id: true, title: true, deadline: true, nextAction: true, nextActionDate: true, followUpAt: true,
        appliedAt: true, lastInteractionAt: true, discoveredAt: true,
        company: { select: { name: true } },
        status: { select: { key: true, label: true } },
        coverLetter: { select: { content: true } },
        generatedCv: { select: { content: true, templateContent: true } },
      },
    }),
    prisma.lead.count({ where: { userId, status: "NEW" } }),
  ]);

  type AgendaItem = { kind: AgendaKind; applicationId: string; company: string; title: string; status: string; what: string; date: string | null; daysFromToday: number | null };
  const items: AgendaItem[] = [];
  for (const application of applications) {
    const sent = SENT_OR_LATER_STAGE_KEYS.includes(application.status.key);
    const base = { applicationId: application.id, company: application.company.name, title: application.title, status: application.status.label };
    const add = (kind: AgendaKind, what: string, date: Date | null) => items.push({ ...base, kind, what, date: iso(date), daysFromToday: daysUntil(date) });

    const toDeadline = daysUntil(application.deadline);
    if (!sent && toDeadline !== null && toDeadline <= settings.deadlineWarningDays) {
      add("deadline", toDeadline < 0 ? `Date limite dépassée de ${-toDeadline} j` : toDeadline === 0 ? "Date limite aujourd'hui" : `Date limite dans ${toDeadline} j`, application.deadline);
    }
    const toNextAction = daysUntil(application.nextActionDate);
    if (toNextAction !== null && toNextAction <= 0) add("nextAction", application.nextAction || "Action prévue", application.nextActionDate);
    const toFollowUp = daysUntil(application.followUpAt);
    if (application.status.key === "APPLIED" && toFollowUp !== null && toFollowUp <= 0) add("followUp", "Relancer", application.followUpAt);
    const ready = Boolean(application.coverLetter?.content?.trim()) && Boolean(application.generatedCv?.content || application.generatedCv?.templateContent);
    if (!sent && ready) add("readyToSend", "Lettre et CV prêts : à envoyer", null);
    const reference = application.lastInteractionAt ?? application.appliedAt ?? application.discoveredAt;
    const silentDays = reference && application.appliedAt ? -(daysUntil(reference) ?? 0) : 0;
    if (silentDays > settings.staleOpportunityDays && !(toFollowUp !== null && toFollowUp <= 0)) add("stale", `Sans réponse depuis ${silentDays} j`, reference);
  }

  items.sort((left, right) => AGENDA_ORDER.indexOf(left.kind) - AGENDA_ORDER.indexOf(right.kind) || (left.daysFromToday ?? 0) - (right.daysFromToday ?? 0));
  await logMcpActivity("getTodayAgenda", { listed: items.length });
  return {
    today: new Date().toISOString().slice(0, 10),
    counts: Object.fromEntries(AGENDA_ORDER.map((kind) => [kind, items.filter((item) => item.kind === kind).length])),
    leadsToSort,
    items: items.slice(0, MAX_AGENDA_ITEMS),
  };
}
