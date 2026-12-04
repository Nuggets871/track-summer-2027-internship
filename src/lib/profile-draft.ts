import type { AppProfile, ProfileEducation, ProfileExperience, ProfileProject } from "@/lib/data/profile";
import type { ProfileLanguage } from "@/lib/job-matching";

/**
 * The shapes the profile form edits, shared by the page (server) and the form
 * (client).
 *
 * `ProfileDraft` is also the parameter of the save action, so it must stay
 * serialisable: dates travel as `YYYY-MM-DD` strings and a missing value is an
 * empty string, never undefined. It lives here rather than in the data layer
 * so a client component can import it without pulling Prisma in.
 */
export type ProfileDraft = {
  firstName: string;
  lastName: string;
  phone: string;
  location: string;
  headline: string;
  summary: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  educationLevel: string;
  fieldOfStudy: string;
  graduationYear: number | null;
  yearsOfExperience: number | null;
  experiences: ProfileExperience[];
  educationHistory: ProfileEducation[];
  projects: ProfileProject[];
  skills: string[];
  languages: ProfileLanguage[];
  workAuthorization: string;
  availabilityNote: string;
  availabilityStart: string | null;
  availabilityEnd: string | null;
  minDurationWeeks: number | null;
  maxDurationWeeks: number | null;
};

/** The form's starting point: empty strings where the database holds null,
 * dates as `YYYY-MM-DD`, so an input never has to guard. The sign-in email is
 * left out on purpose: it is not a profile field. */
export function profileDraft(profile: AppProfile): ProfileDraft {
  const ymd = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : null);
  return {
    firstName: profile.firstName ?? "",
    lastName: profile.lastName ?? "",
    phone: profile.phone ?? "",
    location: profile.location ?? "",
    headline: profile.headline ?? "",
    summary: profile.summary ?? "",
    linkedinUrl: profile.linkedinUrl ?? "",
    githubUrl: profile.githubUrl ?? "",
    portfolioUrl: profile.portfolioUrl ?? "",
    educationLevel: profile.educationLevel ?? "",
    fieldOfStudy: profile.fieldOfStudy ?? "",
    graduationYear: profile.graduationYear ?? null,
    yearsOfExperience: profile.yearsOfExperience ?? null,
    experiences: profile.experiences,
    educationHistory: profile.educationHistory,
    projects: profile.projects,
    skills: profile.skills,
    languages: profile.languages,
    workAuthorization: profile.workAuthorization ?? "",
    availabilityNote: profile.availabilityNote ?? "",
    availabilityStart: ymd(profile.availabilityStart),
    availabilityEnd: ymd(profile.availabilityEnd),
    minDurationWeeks: profile.minDurationWeeks ?? null,
    maxDurationWeeks: profile.maxDurationWeeks ?? null,
  };
}
