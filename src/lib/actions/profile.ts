"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { parseCvWithAI } from "@/lib/ai/prompts/cv-parsing";
import { extractTextFromCvFile } from "@/lib/cv-file-text";
import { normalizeSkillList } from "@/lib/skill-normalization";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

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

const experienceSchema = z.object({
  title: z.string(),
  company: z.string(),
  startDate: z.preprocess(emptyToNull, z.string().nullable().optional()),
  endDate: z.preprocess(emptyToNull, z.string().nullable().optional()),
  description: z.preprocess(emptyToNull, z.string().nullable().optional()),
});

const educationSchema = z.object({
  institution: z.string(),
  degree: z.string(),
  startDate: z.preprocess(emptyToNull, z.string().nullable().optional()),
  endDate: z.preprocess(emptyToNull, z.string().nullable().optional()),
  description: z.preprocess(emptyToNull, z.string().nullable().optional()),
});

const projectSchema = z.object({
  name: z.string(),
  description: z.string(),
  technologies: z.array(z.string()).default([]),
  url: z.preprocess(normalizeUrl, z.string().nullable().optional()),
  repositoryUrl: z.preprocess(normalizeUrl, z.string().nullable().optional()),
});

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
  languages: z.array(z.object({ language: z.string(), level: z.string(), detail: z.preprocess(emptyToNull, z.string().nullable().optional()) })).default([]),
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
      yearsOfExperience: data.yearsOfExperience,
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
  detected: Awaited<ReturnType<typeof parseCvWithAI>>;
};

/**
 * Step 1 of "Upload CV": saves the file as a Document (category CV),
 * extracts its text, and asks the AI to detect structured fields - but
 * does NOT touch the Profile yet. The caller shows a review screen and the
 * user explicitly confirms via `applyCvToProfile` before anything is
 * merged in, so an upload never silently overwrites existing profile data.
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

  const detected = await parseCvWithAI(rawText);

  return { documentId: document.id, rawText, detected };
}

const applyCvSchema = z.object({
  documentId: z.string(),
  rawText: z.string(),
  firstName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  lastName: z.preprocess(emptyToNull, z.string().nullable().optional()),
  email: z.preprocess(emptyToNull, z.string().nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().nullable().optional()),
  location: z.preprocess(emptyToNull, z.string().nullable().optional()),
  headline: z.preprocess(emptyToNull, z.string().nullable().optional()),
  summary: z.preprocess(emptyToNull, z.string().nullable().optional()),
  educationLevel: z.preprocess(emptyToNull, z.string().nullable().optional()),
  fieldOfStudy: z.preprocess(emptyToNull, z.string().nullable().optional()),
  graduationYear: z.preprocess(emptyToNull, z.coerce.number().int().nullable().optional()),
  yearsOfExperience: z.preprocess(emptyToNull, z.coerce.number().int().nullable().optional()),
  skills: z.array(z.string()).default([]),
  languages: z.array(z.object({ language: z.string(), level: z.string(), detail: z.preprocess(emptyToNull, z.string().nullable().optional()) })).default([]),
  experiences: z.array(experienceSchema).default([]),
  educationHistory: z.array(educationSchema).default([]),
  projects: z.array(projectSchema).default([]),
});

/**
 * Step 2: the user has reviewed the detected fields (and possibly edited or
 * unchecked some) - this merges only what was confirmed. Existing profile
 * values are only replaced for the fields explicitly included here.
 */
export async function applyCvToProfile(raw: z.infer<typeof applyCvSchema>) {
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
      ...(data.email ? { email: data.email } : {}),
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
