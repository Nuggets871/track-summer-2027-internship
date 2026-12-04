import type { ProfileDraft } from "@/lib/profile-draft";

/** One entry of a dated list (a job or a study), as the form edits it. */
export type DatedEntry = {
  title: string;
  /** Company for a job, school for a study. */
  place: string;
  start: string;
  end: string;
  description: string;
};

/** A project, with its stack as one comma-separated string. */
export type ProjectEntry = {
  name: string;
  description: string;
  technologies: string;
  url: string;
  repositoryUrl: string;
};

/**
 * How a profile is organised, in the words of the screens that show it.
 *
 * The same four parts are used by the form (one tab each) and by the sidebar
 * (one line each, with what is still missing). They follow the sections the
 * job boards use (personal details and pitch, experience and studies, skills,
 * what the person is looking for), not the columns the profile is stored in.
 */
export type ProfileSection = "profil" | "parcours" | "competences" | "recherche";

export const PROFILE_SECTIONS: { key: ProfileSection; label: string; hint: string }[] = [
  { key: "profil", label: "Profil", hint: "Qui tu es, et comment te joindre." },
  { key: "parcours", label: "Parcours", hint: "Expériences, formations et projets." },
  { key: "competences", label: "Compétences", hint: "Ce que tu sais faire, et en quelles langues." },
  { key: "recherche", label: "Recherche", hint: "Ce que tu cherches, et quand tu es disponible." },
];

/** The section a field belongs to, for the sidebar's count. */
const SECTION_FIELDS: Record<ProfileSection, (keyof ProfileDraft)[]> = {
  profil: ["firstName", "lastName", "phone", "location", "headline", "summary"],
  parcours: ["experiences", "educationHistory", "educationLevel", "graduationYear", "projects"],
  competences: ["skills", "languages"],
  recherche: ["availabilityStart", "minDurationWeeks", "workAuthorization"],
};

const isFilled = (value: ProfileDraft[keyof ProfileDraft]) =>
  typeof value === "string" ? value.trim().length > 0 : Array.isArray(value) ? value.length > 0 : value !== null;

/** How far each part is, in fields filled out of the fields it asks for. Used
 * for the sidebar's bars, never for a decision: saving is always allowed. */
export function sectionProgress(draft: ProfileDraft): Record<ProfileSection, { done: number; total: number }> {
  const entries = Object.fromEntries(
    PROFILE_SECTIONS.map(({ key }) => {
      const fields = SECTION_FIELDS[key];
      return [key, { done: fields.filter((field) => isFilled(draft[field])).length, total: fields.length }];
    }),
  ) as Record<ProfileSection, { done: number; total: number }>;
  return entries;
}

/** The order the sidebar nudges in: the first part still incomplete. */
export function firstIncompleteSection(draft: ProfileDraft): ProfileSection | null {
  const progress = sectionProgress(draft);
  return PROFILE_SECTIONS.find(({ key }) => progress[key].done < progress[key].total)?.key ?? null;
}

// --- Form state <-> plain data ---------------------------------------------

/** Splits a free date as typed into what the profile stores: `YYYY-MM` when a
 * month is known, `YYYY` when only the year is, and the text as typed when it
 * is neither ("été 2024"). A date input with a month would force a day nobody
 * means, so the field stays free text and this is the only formatting rule. */
export function normalizeEntryDate(value: string): string {
  const text = value.trim();
  if (!text) return "";
  const full = text.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (full) return `${full[1]}-${full[2].padStart(2, "0")}`;
  const slash = text.match(/^(\d{1,2})[/.](\d{4})$/);
  if (slash) return `${slash[2]}-${slash[1].padStart(2, "0")}`;
  const year = text.match(/^\d{4}$/);
  if (year) return text;
  return text.replace(/\s+/g, " ");
}

/** "2024-09" reads as "sept. 2024" in the sidebar, the way a CV prints it. */
export function formatEntryDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4})-(\d{2})$/);
  if (!match) return value;
  const months = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const month = Number(match[2]);
  return months[month - 1] ? `${months[month - 1]} ${match[1]}` : value;
}

export function toExperienceEntry(experience: ProfileDraft["experiences"][number]): DatedEntry {
  return {
    title: experience.title,
    place: experience.company,
    start: experience.startDate ?? "",
    end: experience.endDate ?? "",
    description: experience.description ?? "",
  };
}

export function toEducationEntry(education: ProfileDraft["educationHistory"][number]): DatedEntry {
  return {
    title: education.degree,
    place: education.institution,
    start: education.startDate ?? "",
    end: education.endDate ?? "",
    description: education.description ?? "",
  };
}

export function toProjectEntry(project: ProfileDraft["projects"][number]): ProjectEntry {
  return {
    name: project.name,
    description: project.description,
    technologies: project.technologies.join(", "),
    url: project.url ?? "",
    repositoryUrl: project.repositoryUrl ?? "",
  };
}

export const emptyExperience = (): DatedEntry => ({ title: "", place: "", start: "", end: "", description: "" });
export const emptyEducation = (): DatedEntry => ({ title: "", place: "", start: "", end: "", description: "" });
export const emptyProject = (): ProjectEntry => ({ name: "", description: "", technologies: "", url: "", repositoryUrl: "" });

/** Drops the entries left blank, so "Ajouter" then "Enregistrer" stores nothing. */
export function keptExperiences(entries: DatedEntry[]) {
  return entries
    .filter((entry) => entry.title.trim() || entry.place.trim())
    .map((entry) => ({
      title: entry.title.trim(),
      company: entry.place.trim(),
      startDate: normalizeEntryDate(entry.start) || null,
      endDate: normalizeEntryDate(entry.end) || null,
      description: entry.description.trim() || null,
    }));
}

export function keptEducations(entries: DatedEntry[]) {
  return entries
    .filter((entry) => entry.title.trim() || entry.place.trim())
    .map((entry) => ({
      institution: entry.place.trim(),
      degree: entry.title.trim(),
      startDate: normalizeEntryDate(entry.start) || null,
      endDate: normalizeEntryDate(entry.end) || null,
      description: entry.description.trim() || null,
    }));
}

export function keptProjects(entries: ProjectEntry[]) {
  return entries
    .filter((entry) => entry.name.trim())
    .map((entry) => ({
      name: entry.name.trim(),
      description: entry.description.trim(),
      technologies: entry.technologies
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      url: entry.url.trim() || null,
      repositoryUrl: entry.repositoryUrl.trim() || null,
    }));
}

/** Weeks to months for the screen, the way a student says a placement: "6 mois"
 * rather than "26 semaines". The database keeps weeks, so matching does not
 * change. */
export const weeksToMonths = (weeks: number | null) => (weeks ? Math.round((weeks / 52) * 12) : null);
export const monthsToWeeks = (months: number | null) => (months ? Math.round((months / 12) * 52) : null);

/**
 * The first section that needs attention right after a CV is read: a field the
 * import could not fill is more worth a look than one it filled.
 */
export function sectionToReviewAfterCv(draft: ProfileDraft): ProfileSection {
  if (!draft.firstName.trim() || !draft.lastName.trim()) return "profil";
  if (draft.educationHistory.length > 0 && !draft.graduationYear) return "parcours";
  if (draft.experiences.length > 0 && !draft.availabilityStart) return "recherche";
  return "profil";
}
