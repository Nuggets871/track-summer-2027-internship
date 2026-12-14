"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { parseCvWithAI } from "@/lib/ai/prompts/cv-parsing";
import { isAiConfigured } from "@/lib/ai/provider";
import { extractTextFromCvFile } from "@/lib/cv-file-text";
import { parseCvWithRules } from "@/lib/cv-local-parser";
import type { CvParserSource, ParsedCvData } from "@/lib/cv-parsed-data";
import { normalizeSkillList } from "@/lib/skill-normalization";
import { MAX_ENTRY_ITEM_LENGTH, MAX_ENTRY_ITEMS, toEducation, toExperience, toProject } from "@/lib/profile-entries";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

/** The profile stores whole years (Prisma Int). A CV read can measure 2.5
 * years from overlapping periods; round it down instead of rejecting the import. */
const wholeYears = (v: unknown) => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : v;
};

// CV upload hardening: a bounded size and an extension allowlist, enforced
// server-side. The client's `accept` attribute is only a convenience.
const MAX_CV_BYTES = 10 * 1024 * 1024;
const ALLOWED_CV_EXTENSIONS = new Set([".pdf", ".docx", ".doc", ".txt", ".md"]);

/** Accepts "github.com/x" as readily as "https://github.com/x" - job forms
 * and users alike rarely bother typing the scheme, and a link without one
 * silently breaks both the "open" button and copy-paste into most fields. */
const normalizeUrl = (v: unknown) => {
  if (typeof v !== "string" || !v.trim()) return null;
  const trimmed = v.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
};

// Entries arrive in two shapes: the form's, with a list of missions or
// highlights, and the CV readers', with one `description` paragraph. Both go
// through the converters of profile-entries first, so what is stored is
// always the list.
const entryItems = z.array(z.string().max(MAX_ENTRY_ITEM_LENGTH)).max(MAX_ENTRY_ITEMS);

const experienceSchema = z.preprocess(
  (raw) => toExperience(raw) ?? raw,
  z.object({
    title: z.string(),
    company: z.string(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
    missions: entryItems,
  }),
);

const educationSchema = z.preprocess(
  (raw) => toEducation(raw) ?? raw,
  z.object({
    institution: z.string(),
    degree: z.string(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
    highlights: entryItems,
    level: z.string().nullable().optional(),
    highest: z.boolean().optional(),
  }),
);

const certificationSchema = z.object({ name: z.string().trim().max(80), score: z.string().trim().max(40) });

const languageSchema = z.object({
  language: z.string().trim(),
  level: z.string(),
  detail: z.preprocess(emptyToNull, z.string().nullable().optional()),
  certifications: z
    .array(certificationSchema)
    .max(10)
    .transform((list) => list.filter((certification) => certification.name))
    .optional(),
});

const projectSchema = z.preprocess(
  (raw) => toProject(raw) ?? raw,
  z.object({
    name: z.string(),
    organization: z.string().nullable(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
    highlights: entryItems,
    technologies: z.array(z.string()),
    url: z.preprocess(normalizeUrl, z.string().nullable()),
    repositoryUrl: z.preprocess(normalizeUrl, z.string().nullable()),
  }),
);

const profileSchema = z.object({
  firstName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  lastName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  email: z.preprocess(emptyToNull, z.string().nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().nullable().optional()),
  location: z.preprocess(emptyToNull, z.string().nullable().optional()),
  headline: z.preprocess(emptyToNull, z.string().nullable().optional()),
  summary: z.preprocess(emptyToNull, z.string().nullable().optional()),
  linkedinUrl: z.preprocess(normalizeUrl, z.string().nullable().optional()),
  githubUrl: z.preprocess(normalizeUrl, z.string().nullable().optional()),
  portfolioUrl: z.preprocess(normalizeUrl, z.string().nullable().optional()),
  educationLevel: z.preprocess(emptyToNull, z.string().nullable().optional()),
  fieldOfStudy: z.preprocess(emptyToNull, z.string().nullable().optional()),
  graduationYear: z.preprocess(emptyToNull, z.coerce.number().int().nullable().optional()),
  yearsOfExperience: z.coerce.number().int().min(0).default(0),
  experiences: z.array(experienceSchema).default([]),
  educationHistory: z.array(educationSchema).default([]),
  projects: z.array(projectSchema).default([]),
  skills: z.array(z.string()).default([]),
  languages: z.array(languageSchema).default([]),
  workAuthorization: z.preprocess(emptyToNull, z.string().nullable().optional()),
  availabilityNote: z.preprocess(emptyToNull, z.string().nullable().optional()),
  availabilityStart: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  availabilityEnd: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  minDurationWeeks: z.preprocess(emptyToNull, z.coerce.number().int().positive().max(260).nullable().optional()),
  maxDurationWeeks: z.preprocess(emptyToNull, z.coerce.number().int().positive().max(260).nullable().optional()),
});

export type ProfileInput = z.infer<typeof profileSchema>;

export async function updateProfile(raw: ProfileInput) {
  const { id: userId } = await requireUser();
  const data = profileSchema.parse(raw);
  if (data.availabilityStart && data.availabilityEnd && data.availabilityStart > data.availabilityEnd) {
    throw new Error("La date de fin de disponibilité doit être postérieure à la date de début.");
  }
  if (data.minDurationWeeks && data.maxDurationWeeks && data.minDurationWeeks > data.maxDurationWeeks) {
    throw new Error("La durée maximale doit être supérieure ou égale à la durée minimale.");
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      // The email is the sign-in identifier and is changed through the
      // dedicated, verified flow, never as a side effect of editing the
      // profile.
      phone: data.phone,
      location: data.location,
      headline: data.headline,
      summary: data.summary,
      linkedinUrl: data.linkedinUrl,
      githubUrl: data.githubUrl,
      portfolioUrl: data.portfolioUrl,
      educationLevel: data.educationLevel,
      fieldOfStudy: data.fieldOfStudy,
      graduationYear: data.graduationYear,
      yearsOfExperience: data.yearsOfExperience ?? 0,
      experiences: JSON.stringify(data.experiences),
      educationHistory: JSON.stringify(data.educationHistory),
      projects: JSON.stringify(data.projects),
      skills: JSON.stringify(normalizeSkillList(data.skills)),
      languages: JSON.stringify(data.languages),
      workAuthorization: data.workAuthorization,
      availabilityNote: data.availabilityNote,
      availabilityStart: data.availabilityStart,
      availabilityEnd: data.availabilityEnd,
      minDurationWeeks: data.minDurationWeeks,
      maxDurationWeeks: data.maxDurationWeeks,
    },
  });

  revalidatePath("/", "layout");
  revalidatePath("/profile");
}

/**
 * What the profile form sends. `ProfileDraft` with the empty-string-to-null
 * rule applied to the text fields: the form is honest about "nothing typed"
 * by sending "", the database has one way of saying it, null.
 *
 * A link is normalised rather than validated: somebody typing "github.com/me"
 * means a link, and the scheme is added for them. A field left empty lands as
 * null, so clearing a phone number really clears it, unlike the CV import
 * which only ever adds what the file held.
 */
const draftSchema = z.object({
  firstName: z.string().trim(),
  lastName: z.string().trim(),
  phone: z.preprocess(emptyToNull, z.string().trim().nullable()),
  location: z.preprocess(emptyToNull, z.string().trim().nullable()),
  headline: z.preprocess(emptyToNull, z.string().trim().nullable()),
  summary: z.preprocess(emptyToNull, z.string().trim().nullable()),
  linkedinUrl: z.preprocess(normalizeUrl, z.string().nullable()),
  githubUrl: z.preprocess(normalizeUrl, z.string().nullable()),
  portfolioUrl: z.preprocess(normalizeUrl, z.string().nullable()),
  educationLevel: z.preprocess(emptyToNull, z.string().nullable()),
  fieldOfStudy: z.preprocess(emptyToNull, z.string().trim().nullable()),
  graduationYear: z.preprocess(emptyToNull, z.coerce.number().int().nullable()),
  yearsOfExperience: z.preprocess(emptyToNull, z.coerce.number().int().min(0).nullable()),
  experiences: z.array(experienceSchema).default([]),
  educationHistory: z.array(educationSchema).default([]),
  projects: z.array(projectSchema).default([]),
  skills: z.array(z.string()).default([]),
  languages: z.array(languageSchema).default([]),
  workAuthorization: z.preprocess(emptyToNull, z.string().trim().nullable()),
  availabilityNote: z.preprocess(emptyToNull, z.string().trim().nullable()),
  availabilityStart: z.preprocess(emptyToNull, z.string().nullable()),
  availabilityEnd: z.preprocess(emptyToNull, z.string().nullable()),
  minDurationWeeks: z.preprocess(emptyToNull, z.coerce.number().int().positive().max(260).nullable()),
  maxDurationWeeks: z.preprocess(emptyToNull, z.coerce.number().int().positive().max(260).nullable()),
});

/**
 * Saves the profile form.
 *
 * One action for the four tabs: a section is saved with the whole draft, so
 * moving from one tab to the next never loses a field typed in another. The
 * checks are the same as updateProfile's, with the two that a person can
 * actually cause named in the message rather than thrown as a stack trace.
 */
export async function saveProfileDraft(raw: z.infer<typeof draftSchema>) {
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Certains champs ne sont pas valides. Vérifie les années et les liens.");
  }
  const data = parsed.data;
  if (data.availabilityStart && data.availabilityEnd && data.availabilityStart > data.availabilityEnd) {
    throw new Error("La date de fin de disponibilité doit être postérieure à la date de début.");
  }
  if (data.minDurationWeeks && data.maxDurationWeeks && data.minDurationWeeks > data.maxDurationWeeks) {
    throw new Error("La durée maximale doit être supérieure ou égale à la durée minimale.");
  }

  const { id: userId } = await requireUser();
  await prisma.user.update({
    where: { id: userId },
    data: {
      firstName: data.firstName || null,
      lastName: data.lastName || null,
      phone: data.phone,
      location: data.location,
      headline: data.headline,
      summary: data.summary,
      linkedinUrl: data.linkedinUrl,
      githubUrl: data.githubUrl,
      portfolioUrl: data.portfolioUrl,
      educationLevel: data.educationLevel,
      fieldOfStudy: data.fieldOfStudy,
      graduationYear: data.graduationYear,
      // The form asks for it (Formation > Années d'expérience), and the draft
      // always carries the current value, so a cleared field really clears.
      yearsOfExperience: data.yearsOfExperience ?? 0,
      experiences: JSON.stringify(data.experiences),
      educationHistory: JSON.stringify(data.educationHistory),
      projects: JSON.stringify(data.projects),
      skills: JSON.stringify(normalizeSkillList(data.skills)),
      languages: JSON.stringify(data.languages.filter((language) => language.language.trim())),
      workAuthorization: data.workAuthorization,
      availabilityNote: data.availabilityNote,
      availabilityStart: data.availabilityStart ? new Date(`${data.availabilityStart}T00:00:00`) : null,
      availabilityEnd: data.availabilityEnd ? new Date(`${data.availabilityEnd}T00:00:00`) : null,
      minDurationWeeks: data.minDurationWeeks,
      maxDurationWeeks: data.maxDurationWeeks,
    },
  });

  revalidatePath("/", "layout");
  revalidatePath("/profile");
}

/** Adds one user-confirmed skill without replacing the rest of the profile. */
export async function addSkillToProfile(rawSkill: string) {
  const skill = z.string().trim().min(1).max(80).parse(rawSkill);
  const { id: userId } = await requireUser();
  const profile = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { skills: true } });
  const current = JSON.parse(profile.skills ?? "[]") as string[];
  const skills = normalizeSkillList([...current, skill]);
  await prisma.user.update({ where: { id: userId }, data: { skills: JSON.stringify(skills) } });
  revalidatePath("/", "layout");
  revalidatePath("/profile");
  return skills;
}

// --- CV upload & parsing --------------------------------------------------

export type CvParsePreview = {
  documentId: string;
  rawText: string;
  detected: ParsedCvData | null;
  source: CvParserSource;
  /** Whether an AI key is available for the optional second pass. The fast
   * local parser does not need a key. */
  aiConfigured: boolean;
  /** Why the local pass found no usable fields, if it did. */
  problem: string | null;
};

/**
 * Step 1 of "Upload CV": saves the file as a Document (category CV),
 * extracts its text, and immediately runs a bounded local parser. It does
 * NOT call the network or touch the profile yet. If the result is incomplete,
 * the person can explicitly ask the AI to enrich it. Once confirmed, the
 * fields pre-fill the normal profile form for them to check and edit.
 */
export async function uploadAndParseCv(formData: FormData): Promise<CvParsePreview> {
  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) throw new Error("Aucun fichier fourni");
  if (file.size > MAX_CV_BYTES) throw new Error("Fichier trop volumineux (10 Mo maximum).");

  const extension = (file.name.match(/\.[^.]+$/)?.[0] ?? "").toLowerCase();
  if (extension && !ALLOWED_CV_EXTENSIONS.has(extension)) {
    throw new Error("Format non pris en charge · utilise un PDF, DOCX ou TXT.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const rawText = await extractTextFromCvFile(buffer, file.name, file.type || null);
  if (!rawText.trim()) throw new Error("Impossible d'extraire du texte de ce fichier.");

  const { mkdir, writeFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const { randomUUID } = await import("node:crypto");
  const uploadsDir = path.join(process.cwd(), "uploads");
  await mkdir(uploadsDir, { recursive: true });
  const ext = extension || ".txt";
  const storedName = `${randomUUID()}${ext}`;
  await writeFile(path.join(uploadsDir, storedName), buffer);

  const { id: userId } = await requireUser();
  const document = await prisma.document.create({
    data: {
      userId,
      name: file.name.replace(/\.[^.]+$/, ""),
      category: "CV",
      version: "v1",
      filePath: storedName,
      fileSize: file.size,
      mimeType: file.type || null,
    },
  });

  // The key is only checked to show the optional enrichment control. The first
  // pass below never waits for it or calls a model.
  const aiConfigured = await isAiConfigured();
  const local = parseCvWithRules(rawText);
  const detected = hasParsedCvData(local) ? local : null;
  const problem = detected
    ? missingPartsNote(local)
    : "La lecture du CV n'a repéré aucun champ sûr à préremplir. Tu peux compléter le formulaire à la main ou demander une lecture par IA.";

  return { documentId: document.id, rawText, detected, source: "rules", aiConfigured, problem };
}

/**
 * What is missing, in one sentence, so the preview says what the form still
 * needs instead of pretending the CV said everything.
 */
function missingPartsNote(data: ParsedCvData) {
  const missing: string[] = [];
  if (!data.experiences.length) missing.push("tes expériences");
  if (!data.educationHistory.length) missing.push("ta formation");
  if (!data.skills.length) missing.push("tes compétences");
  return missing.length ? `Pas trouvé : ${missing.join(", ")}. La lecture par IA peut les retrouver si le CV les mentionne autrement.` : null;
}

function hasParsedCvData(data: ParsedCvData) {
  return Boolean(
    data.firstName || data.lastName || data.email || data.phone || data.location || data.headline || data.summary ||
      data.educationLevel || data.fieldOfStudy || data.graduationYear || data.yearsOfExperience || data.skills.length ||
      data.languages.length || data.experiences.length || data.educationHistory.length || data.projects.length,
  );
}

/**
 * Optional second pass requested by the user. It is deliberately separate
 * from uploadAndParseCv so the profile form can appear immediately while the
 * local result is already available.
 */
export async function enrichCvWithAI(rawText: string): Promise<ParsedCvData> {
  const text = z.string().trim().min(1).max(100_000).parse(rawText);
  await requireUser();
  if (!(await isAiConfigured())) throw new Error("Configure une clé IA pour demander cette lecture.");
  const detected = await parseCvWithAI(text);
  if (!detected || !hasParsedCvData(detected)) {
    throw new Error("L'IA n'a pas pu structurer ce CV cette fois. Tu peux garder la lecture rapide et corriger le formulaire.");
  }
  return detected;
}

const applyCvSchema = z.object({
  documentId: z.string(),
  rawText: z.string(),
  firstName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  lastName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().nullable().optional()),
  location: z.preprocess(emptyToNull, z.string().nullable().optional()),
  headline: z.preprocess(emptyToNull, z.string().nullable().optional()),
  summary: z.preprocess(emptyToNull, z.string().nullable().optional()),
  educationLevel: z.preprocess(emptyToNull, z.string().nullable().optional()),
  fieldOfStudy: z.preprocess(emptyToNull, z.string().nullable().optional()),
  graduationYear: z.preprocess(emptyToNull, z.coerce.number().int().nullable().optional()),
  yearsOfExperience: z.preprocess((v) => emptyToNull(wholeYears(v)), z.coerce.number().int().nullable().optional()),
  skills: z.array(z.string()).default([]),
  languages: z.array(languageSchema).default([]),
  experiences: z.array(experienceSchema).default([]),
  educationHistory: z.array(educationSchema).default([]),
  projects: z.array(projectSchema).default([]),
});

/**
 * Step 2: the user has accepted the CV read. Detected fields pre-fill the
 * normal form, where each value can then be corrected or cleared by hand.
 * Existing profile values are only replaced where the CV found a value.
 */
export async function applyCvToProfile(raw: z.input<typeof applyCvSchema>) {
  const data = applyCvSchema.parse(raw);
  const { id: userId } = await requireUser();

  await prisma.user.update({
    where: { id: userId },
    data: {
      cvDocumentId: data.documentId,
      cvRawText: data.rawText,
      cvParsedAt: new Date(),
      ...(data.firstName ? { firstName: data.firstName } : {}),
      ...(data.lastName ? { lastName: data.lastName } : {}),
      ...(data.phone ? { phone: data.phone } : {}),
      ...(data.location ? { location: data.location } : {}),
      ...(data.headline ? { headline: data.headline } : {}),
      ...(data.summary ? { summary: data.summary } : {}),
      ...(data.educationLevel ? { educationLevel: data.educationLevel } : {}),
      ...(data.fieldOfStudy ? { fieldOfStudy: data.fieldOfStudy } : {}),
      ...(data.graduationYear ? { graduationYear: data.graduationYear } : {}),
      ...(data.yearsOfExperience !== null && data.yearsOfExperience !== undefined
        ? { yearsOfExperience: data.yearsOfExperience }
        : {}),
      ...(data.skills.length ? { skills: JSON.stringify(normalizeSkillList(data.skills)) } : {}),
      ...(data.languages.length ? { languages: JSON.stringify(data.languages) } : {}),
      ...(data.experiences.length ? { experiences: JSON.stringify(data.experiences) } : {}),
      ...(data.educationHistory.length ? { educationHistory: JSON.stringify(data.educationHistory) } : {}),
      ...(data.projects.length ? { projects: JSON.stringify(data.projects) } : {}),
    },
  });

  revalidatePath("/", "layout");
  revalidatePath("/profile");
}

// --- Reference cover letter ----------------------------------------------

export type ReferenceLetterPreview = { documentId: string; rawText: string };

/**
 * Stores the candidate's own past cover letter as a local reference. Used as
 * the voice/structure anchor when drafting a new one - it never overwrites
 * anything else and is entirely optional.
 */
export async function importReferenceCoverLetter(formData: FormData): Promise<ReferenceLetterPreview> {
  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) throw new Error("Aucun fichier fourni");
  if (file.size > MAX_CV_BYTES) throw new Error("Fichier trop volumineux (10 Mo maximum).");

  const extension = (file.name.match(/\.[^.]+$/)?.[0] ?? "").toLowerCase();
  if (extension && !ALLOWED_CV_EXTENSIONS.has(extension)) {
    throw new Error("Format non pris en charge · utilise un PDF, DOCX ou TXT.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const rawText = await extractTextFromCvFile(buffer, file.name, file.type || null);
  if (!rawText.trim()) throw new Error("Impossible d'extraire du texte de ce fichier.");

  const { mkdir, writeFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const { randomUUID } = await import("node:crypto");
  const uploadsDir = path.join(process.cwd(), "uploads");
  await mkdir(uploadsDir, { recursive: true });
  const storedName = `${randomUUID()}${extension || ".txt"}`;
  await writeFile(path.join(uploadsDir, storedName), buffer);

  const { id: userId } = await requireUser();
  const document = await prisma.document.create({
    data: {
      userId,
      name: `${file.name.replace(/\.[^.]+$/, "")} (lettre de référence)`,
      category: "COVER_LETTER",
      version: "v1",
      filePath: storedName,
      fileSize: file.size,
      mimeType: file.type || null,
    },
  });

  await prisma.user.update({
    where: { id: userId },
    data: { coverLetterReference: rawText, coverLetterReferenceDocumentId: document.id },
  });

  revalidatePath("/", "layout");
  revalidatePath("/profile");
  return { documentId: document.id, rawText };
}

export async function saveReferenceCoverLetterText(rawText: string) {
  const text = z.string().trim().max(50_000).parse(rawText);
  const { id: userId } = await requireUser();
  await prisma.user.update({
    where: { id: userId },
    data: { coverLetterReference: text || null },
  });
  revalidatePath("/", "layout");
  revalidatePath("/profile");
}

export async function clearReferenceCoverLetter() {
  const { id: userId } = await requireUser();
  await prisma.user.update({
    where: { id: userId },
    data: { coverLetterReference: null, coverLetterReferenceDocumentId: null },
  });
  revalidatePath("/", "layout");
  revalidatePath("/profile");
}
