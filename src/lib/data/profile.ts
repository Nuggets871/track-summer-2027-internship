import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import type { ProfileForMatching, ProfileLanguage } from "@/lib/job-matching";
import { requireUser } from "@/lib/auth/dal";

/**
 * The candidate profile is the signed-in user's own row: identity, CV, skills
 * and availability live on User, so there is no workspace to switch between.
 */

export async function getCurrentUserRow() {
  const { id } = await requireUser();
  return prisma.user.findUniqueOrThrow({ where: { id } });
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

/** A name safe to show everywhere: the full name, then the email, then a
 * neutral fallback. */
export function profileDisplayName(user: {
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}): string {
  const explicit = user.name?.trim();
  if (explicit) return explicit;
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return fullName || user.email?.split("@")[0] || "Mon compte";
}

export async function getProfile(): Promise<AppProfile> {
  const row = await getCurrentUserRow();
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

/** Profile completeness, used to nudge the user when the Match Score cannot
 * be trusted yet for lack of input. */
export function isProfileMinimallyComplete(profile: AppProfile): boolean {
  return profile.skills.length > 0 || profile.educationLevel !== null || profile.experiences.length > 0;
}
