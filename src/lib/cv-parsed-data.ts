import type { ProfileEducation, ProfileExperience, ProfileProject } from "@/lib/profile-entries";
import type { ProfileLanguage } from "@/lib/job-matching";

/** The common shape returned by both the local CV rules and optional AI
 * enrichment. A missing guess is null or an empty list, never an invented
 * value.
 *
 * The entries are the profile's own (see profile-entries.ts): one item per
 * mission, the setting of a personal experience in `organization`, the level
 * of each degree. A CV read can therefore land in the profile as it is,
 * without a paragraph to split again. Ongoing entries end with null, as in
 * the form. */
export type ParsedCvExperience = ProfileExperience;
export type ParsedCvEducation = Omit<ProfileEducation, "highest">;
export type ParsedCvProject = ProfileProject;
export type ParsedCvLanguage = ProfileLanguage;

export type ParsedCvData = {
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
  educationLevel: string | null;
  fieldOfStudy: string | null;
  graduationYear: number | null;
  yearsOfExperience: number | null;
  skills: string[];
  languages: ParsedCvLanguage[];
  experiences: ParsedCvExperience[];
  educationHistory: ParsedCvEducation[];
  projects: ParsedCvProject[];
};

export type CvParserSource = "rules" | "ai";

/**
 * Keep facts the quick pass found when the model leaves a field empty. The AI
 * version wins when both have a value; lists use the AI's structured entries
 * when present and fall back to the local extraction otherwise. Skills and
 * languages are unioned because a short model response can omit a name that
 * the local pass matched exactly.
 */
export function mergeParsedCvData(local: ParsedCvData | null, ai: ParsedCvData): ParsedCvData {
  if (!local) return ai;
  const languages = new Map(local.languages.map((item) => [languageKey(item.language), item]));
  for (const item of ai.languages) {
    const key = languageKey(item.language);
    // A certificate either pass found is kept: a short answer can drop one.
    const certifications = mergeCertifications(languages.get(key)?.certifications, item.certifications);
    languages.set(key, certifications.length ? { ...item, certifications } : item);
  }

  return {
    firstName: ai.firstName ?? local.firstName,
    lastName: ai.lastName ?? local.lastName,
    email: ai.email ?? local.email,
    phone: ai.phone ?? local.phone,
    location: ai.location ?? local.location,
    headline: ai.headline ?? local.headline,
    summary: ai.summary ?? local.summary,
    linkedinUrl: ai.linkedinUrl ?? local.linkedinUrl,
    githubUrl: ai.githubUrl ?? local.githubUrl,
    portfolioUrl: ai.portfolioUrl ?? local.portfolioUrl,
    educationLevel: ai.educationLevel ?? local.educationLevel,
    fieldOfStudy: ai.fieldOfStudy ?? local.fieldOfStudy,
    graduationYear: ai.graduationYear ?? local.graduationYear,
    yearsOfExperience: ai.yearsOfExperience ?? local.yearsOfExperience,
    skills: uniqueStrings([...ai.skills, ...local.skills]),
    languages: [...languages.values()],
    experiences: mergeEntries(local.experiences, ai.experiences, (item) => [item.title, item.company, item.startDate, item.endDate]),
    educationHistory: mergeEntries(local.educationHistory, ai.educationHistory, (item) => [item.degree, item.institution, item.startDate, item.endDate]),
    projects: mergeEntries(local.projects, ai.projects, (item) => [item.name]),
  };
}

function mergeEntries<T>(local: T[], ai: T[], identity: (item: T) => (string | null | undefined)[]) {
  const result = [...local];
  for (const item of ai) {
    const fields = identity(item).map(identityKey);
    const index = result.findIndex((candidate) => {
      const previous = identity(candidate).map(identityKey);
      const namesMatch = previous[0] && fields[0] && previous[0] === fields[0];
      const secondMatch = previous[1] && fields[1] && previous[1] === fields[1];
      const datesMatch = previous.length >= 4 && fields.length >= 4 && previous[2] && previous[3] && previous[2] === fields[2] && previous[3] === fields[3];
      return namesMatch && (secondMatch || datesMatch || fields.length === 1);
    });
    if (index === -1) result.push(item);
    else result[index] = mergeObjects(result[index], item);
  }
  return result;
}

function mergeObjects<T>(local: T, ai: T): T {
  if (typeof local !== "object" || local === null || typeof ai !== "object" || ai === null) return ai;
  const result = { ...local } as Record<string, unknown>;
  for (const [key, value] of Object.entries(ai as Record<string, unknown>)) {
    const localValue = result[key];
    if (Array.isArray(value)) {
      result[key] = value.length ? value : localValue;
    } else if (value !== null && value !== undefined && value !== "") result[key] = value;
    else if (localValue !== null && localValue !== undefined && localValue !== "") result[key] = localValue;
  }
  return result as T;
}

export function mergeCertifications(
  first: ParsedCvLanguage["certifications"],
  second: ParsedCvLanguage["certifications"],
): NonNullable<ParsedCvLanguage["certifications"]> {
  const byName = new Map<string, NonNullable<ParsedCvLanguage["certifications"]>[number]>();
  for (const certification of [...(first ?? []), ...(second ?? [])]) {
    const key = languageKey(certification.name);
    if (!key) continue;
    const previous = byName.get(key);
    byName.set(key, previous && !certification.score.trim() ? previous : certification);
  }
  return [...byName.values()];
}

function uniqueStrings(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function languageKey(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

const identityKey = (value: string | null | undefined) => (value ? languageKey(value) : "");
