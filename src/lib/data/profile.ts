import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import type { ProfileForMatching, ProfileLanguage } from "@/lib/job-matching";
import { getActiveProfileId } from "@/lib/data/active-profile";

/**
 * The candidate profile used by the app. Every read and write is scoped to the
 * active profile (see src/lib/data/active-profile.ts): opportunities, leads,
 * documents and search memory each belong to exactly one profile.
 */
export async function getActiveProfileRow() {
  const profileId = await getActiveProfileId();
  const row = await prisma.profile.findUnique({ where: { id: profileId } });
  if (row) return row;

  // The id came from the setting but the row vanished between the two queries
  // (e.g. a concurrent delete). Re-resolve once instead of crashing.
  const fallbackId = await getActiveProfileId();
  return prisma.profile.findUniqueOrThrow({ where: { id: fallbackId } });
}

export type ProfileExperience = {
  title: string;
  company: string;
  startDate: string | null;
  endDate: string | null;
  description: string | null;
};

export type ProfileEducation = {
  institution: string;
  degree: string;
  startDate: string | null;
  endDate: string | null;
  description: string | null;
};

export type ProfileProject = {
  name: string;
  description: string;
  technologies: string[];
  url: string | null;
  repositoryUrl: string | null;
};

export type AppProfile = ProfileForMatching & {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  headline: string | null;
  summary: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  fieldOfStudy: string | null;
  experiences: ProfileExperience[];
  educationHistory: ProfileEducation[];
  projects: ProfileProject[];
  cvDocumentId: string | null;
  cvRawText: string | null;
  cvParsedAt: Date | null;
  coverLetterReference: string | null;
  coverLetterReferenceDocumentId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** A name safe to show everywhere: the explicit label, then the candidate's
 * name, then a neutral fallback. */
export function profileDisplayName(profile: {
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): string {
  const explicit = profile.name?.trim();
  if (explicit) return explicit;
  const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim();
  return fullName || "Profil sans nom";
}

export async function getProfile(): Promise<AppProfile> {
  const row = await getActiveProfileRow();
  return {
    id: row.id,
    name: profileDisplayName(row),
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    location: row.location,
    headline: row.headline,
    summary: row.summary,
    linkedinUrl: row.linkedinUrl,
    githubUrl: row.githubUrl,
    portfolioUrl: row.portfolioUrl,
    educationLevel: row.educationLevel,
    fieldOfStudy: row.fieldOfStudy,
    graduationYear: row.graduationYear,
    yearsOfExperience: row.yearsOfExperience,
    experiences: safeJsonParse<ProfileExperience[]>(row.experiences, []),
    educationHistory: safeJsonParse<ProfileEducation[]>(row.educationHistory, []),
    projects: safeJsonParse<ProfileProject[]>(row.projects, []),
    skills: safeJsonParse<string[]>(row.skills, []),
    languages: safeJsonParse<ProfileLanguage[]>(row.languages, []),
    workAuthorization: row.workAuthorization,
    availabilityNote: row.availabilityNote,
    availabilityStart: row.availabilityStart,
    availabilityEnd: row.availabilityEnd,
    minDurationWeeks: row.minDurationWeeks,
    maxDurationWeeks: row.maxDurationWeeks,
    cvDocumentId: row.cvDocumentId,
    cvRawText: row.cvRawText,
    cvParsedAt: row.cvParsedAt,
    coverLetterReference: row.coverLetterReference,
    coverLetterReferenceDocumentId: row.coverLetterReferenceDocumentId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type ProfileSummary = {
  id: string;
  name: string;
  headline: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  createdAt: Date;
  updatedAt: Date;
  applicationCount: number;
  leadCount: number;
  documentCount: number;
};

/** Lightweight list for the switcher and the "Profils" manager page. */
export async function getProfileSummaries(): Promise<ProfileSummary[]> {
  // Guarantees the list is never empty on a brand-new database (the switcher
  // and the profiles page both assume at least one workspace exists).
  await getActiveProfileId();
  const rows = await prisma.profile.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      headline: true,
      firstName: true,
      lastName: true,
      email: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          applications: { where: { deletedAt: null } },
          leads: true,
          documents: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: profileDisplayName(row),
    headline: row.headline,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    applicationCount: row._count.applications,
    leadCount: row._count.leads,
    documentCount: row._count.documents,
  }));
}

/** Profile completeness — used to nudge the user from Home/Opportunity
 * pages when the Match Score can't be trusted yet for lack of input. */
export function isProfileMinimallyComplete(profile: AppProfile): boolean {
  return profile.skills.length > 0 || profile.educationLevel !== null || profile.experiences.length > 0;
}
