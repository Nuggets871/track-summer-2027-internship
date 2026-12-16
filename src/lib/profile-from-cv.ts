import type { ParsedCvData } from "@/lib/cv-parsed-data";
import type { ProfileLanguage } from "@/lib/job-matching";
import type { ProfileEducation, ProfileExperience, ProfileProject } from "@/lib/profile-entries";
import { experienceYears, inferEducationLevel, toExperienceEntry } from "@/lib/profile-form";
import { normalizeSkillList } from "@/lib/skill-normalization";

/** Every profile field a CV can fill. An import rewrites all of them. */
export type CvProfileFields = {
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  location: string | null;
  headline: string | null;
  summary: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  educationLevel: string | null;
  fieldOfStudy: string | null;
  graduationYear: number | null;
  yearsOfExperience: number;
  skills: string[];
  languages: ProfileLanguage[];
  experiences: ProfileExperience[];
  educationHistory: ProfileEducation[];
  projects: ProfileProject[];
};

const LEVEL_RANK = ["HIGH_SCHOOL", "ASSOCIATE", "BACHELOR", "MASTER", "PHD"];
const yearOf = (value: string | null) => Number(value?.match(/\b(?:19|20)\d{2}\b/)?.[0]) || null;

/**
 * The profile a CV makes on its own. Importing a CV starts the profile over:
 * what was there before, typed by hand or read from an older CV, is replaced,
 * and a field the CV does not fill is left empty.
 *
 * The degree of the highest level is marked as the highest, as the form
 * would, so the matching reads a level right after the import.
 */
export function profileFromCv(found: ParsedCvData): CvProfileFields {
  const levelOf = (entry: Omit<ProfileEducation, "highest">) => entry.level || inferEducationLevel(entry.degree);
  const top = found.educationHistory.reduce<number>(
    (best, entry, index) =>
      best === -1 || LEVEL_RANK.indexOf(levelOf(entry)) > LEVEL_RANK.indexOf(levelOf(found.educationHistory[best])) ? index : best,
    -1,
  );
  const educationHistory: ProfileEducation[] = found.educationHistory.map((entry, index) => ({
    ...entry,
    level: levelOf(entry) || null,
    highest: index === top && LEVEL_RANK.includes(levelOf(entry)),
  }));
  const highest = educationHistory.find((entry) => entry.highest) ?? null;

  return {
    firstName: found.firstName,
    lastName: found.lastName,
    phone: found.phone,
    location: found.location,
    headline: found.headline,
    summary: found.summary,
    linkedinUrl: found.linkedinUrl,
    githubUrl: found.githubUrl,
    portfolioUrl: found.portfolioUrl,
    educationLevel: found.educationLevel || highest?.level || null,
    fieldOfStudy: found.fieldOfStudy || highest?.degree || null,
    graduationYear: found.graduationYear ?? (highest ? (yearOf(highest.endDate) ?? yearOf(highest.startDate)) : null),
    yearsOfExperience: experienceYears(found.experiences.map(toExperienceEntry)) ?? found.yearsOfExperience ?? 0,
    skills: normalizeSkillList(found.skills),
    languages: found.languages,
    experiences: found.experiences,
    educationHistory,
    projects: found.projects,
  };
}
