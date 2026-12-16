import type { ProfileDraft } from "@/lib/profile-draft";
import { cleanItems, type ProfileEducation, type ProfileExperience, type ProfileProject } from "@/lib/profile-entries";

/** The three lists of the path, in the order the form shows them. */
export type PathKind = "experience" | "education" | "personal";

/**
 * One entry of the path as the form edits it, whatever its kind: a title, a
 * place, two dates and its items (missions for a job). The last three fields
 * only mean something for a personal experience.
 *
 * Items are kept as typed, blank ones included, so a mission being written
 * stays on screen; the kept* functions clean them on the way out.
 */
export type PathEntry = {
  /** Stable React key: entries move when they are sorted. */
  key: string;
  title: string;
  /** Company for a job, school for a study, setting for a personal one. */
  place: string;
  start: string;
  end: string;
  items: string[];
  technologies: string;
  url: string;
  repositoryUrl: string;
  /** A study's level (EDUCATION_LEVELS), empty to let the title decide. */
  level: string;
  /** A study marked as the highest degree. */
  highest: boolean;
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

export const PROFILE_SECTIONS: { key: ProfileSection; label: string }[] = [
  { key: "profil", label: "Profil" },
  { key: "parcours", label: "Parcours" },
  { key: "competences", label: "Compétences" },
  { key: "recherche", label: "Recherche" },
];

/** The section a field belongs to, for the sidebar's count. */
const SECTION_FIELDS: Record<ProfileSection, (keyof ProfileDraft)[]> = {
  profil: ["firstName", "lastName", "phone", "location", "headline", "summary"],
  parcours: ["experiences", "educationHistory", "educationLevel", "projects"],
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

/** A stored date as the form shows it: "2024-09" is typed "09/2024" here. */
export function displayEntryDate(value: string | null | undefined): string {
  const match = value?.match(/^(\d{4})-(\d{2})$/);
  return match ? `${match[2]}/${match[1]}` : (value ?? "");
}

let lastKey = 0;
const newKey = () => `entry-${++lastKey}`;

export const emptyPathEntry = (): PathEntry => ({
  key: newKey(),
  title: "",
  place: "",
  start: "",
  end: "",
  items: [],
  technologies: "",
  url: "",
  repositoryUrl: "",
  level: "",
  highest: false,
});

export function toExperienceEntry(experience: ProfileExperience): PathEntry {
  return {
    ...emptyPathEntry(),
    title: experience.title,
    place: experience.company,
    start: displayEntryDate(experience.startDate),
    end: displayEntryDate(experience.endDate),
    items: experience.missions,
  };
}

export function toEducationEntry(education: ProfileEducation): PathEntry {
  return {
    ...emptyPathEntry(),
    title: education.degree,
    place: education.institution,
    start: displayEntryDate(education.startDate),
    end: displayEntryDate(education.endDate),
    items: education.highlights,
    level: education.level ?? "",
    highest: education.highest === true,
  };
}

export function toProjectEntry(project: ProfileProject): PathEntry {
  return {
    ...emptyPathEntry(),
    title: project.name,
    place: project.organization ?? "",
    start: displayEntryDate(project.startDate),
    end: displayEntryDate(project.endDate),
    items: project.highlights,
    technologies: project.technologies.join(", "),
    url: project.url ?? "",
    repositoryUrl: project.repositoryUrl ?? "",
  };
}

const isBlank = (entry: PathEntry) => !entry.title.trim() && !entry.place.trim();
const dates = (entry: PathEntry) => ({
  startDate: normalizeEntryDate(entry.start) || null,
  endDate: normalizeEntryDate(entry.end) || null,
});

/** Drops the entries left blank, so "Ajouter" then "Enregistrer" stores nothing. */
export function keptExperiences(entries: PathEntry[]): ProfileExperience[] {
  return entries.filter((entry) => !isBlank(entry)).map((entry) => ({
    title: entry.title.trim(),
    company: entry.place.trim(),
    ...dates(entry),
    missions: cleanItems(entry.items),
  }));
}

export function keptEducations(entries: PathEntry[]): ProfileEducation[] {
  return entries.filter((entry) => !isBlank(entry)).map((entry) => ({
    institution: entry.place.trim(),
    degree: entry.title.trim(),
    ...dates(entry),
    highlights: cleanItems(entry.items),
    level: entry.level || inferEducationLevel(entry.title),
    highest: entry.highest,
  }));
}

export function keptProjects(entries: PathEntry[]): ProfileProject[] {
  // A setting alone (picked from the list) is not an entry yet.
  return entries.filter((entry) => entry.title.trim()).map((entry) => ({
    name: entry.title.trim(),
    organization: entry.place.trim() || null,
    ...dates(entry),
    highlights: cleanItems(entry.items),
    technologies: entry.technologies
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    url: entry.url.trim() || null,
    repositoryUrl: entry.repositoryUrl.trim() || null,
  }));
}

// --- Smart defaults -----------------------------------------------------------

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// The words a diploma's name carries, from the highest level down: the first
// rule that matches wins, so "Master après une licence" reads as a master.
const LEVEL_RULES: { level: string; pattern: RegExp }[] = [
  { level: "PHD", pattern: /\b(?:phd|doctorat|doctorate|these)\b/ },
  { level: "MASTER", pattern: /\b(?:master|mba|msc|mastere|bac\s*\+\s*[5-8]|ingenieur|engineering|grande ecole|programme grande ecole|pge)\b/ },
  { level: "BACHELOR", pattern: /\b(?:bachelor|licence|bsc|but|bac\s*\+\s*[34])\b/ },
  { level: "ASSOCIATE", pattern: /\b(?:bts|dut|deug|deust|prepa|cpge|classe preparatoire|bac\s*\+\s*[12])\b/ },
  { level: "HIGH_SCHOOL", pattern: /\b(?:baccalaureat|bac|lycee|high school)\b/ },
];

/** The level a diploma's name says, so the person rarely has to pick it:
 * "Master Data Science" is a master, "BTS SIO" a bac+2. Empty when unsure. */
export function inferEducationLevel(title: string): string {
  const value = fold(title);
  // A level the title states, "(Niveau Licence)" or "(level: bac+3)", beats
  // the words of the diploma: a school can be left after its first year.
  const stated = value.match(/\((?:niveau|level)\s*:?\s*([^)]+)\)/)?.[1];
  const statedLevel = stated ? LEVEL_RULES.find(({ pattern }) => pattern.test(stated))?.level : undefined;
  return statedLevel ?? LEVEL_RULES.find(({ pattern }) => pattern.test(value))?.level ?? "";
}

/** What the profile's summary fields say about studies, read from the entry
 * marked as the highest degree: its level, its name and its year (the end,
 * planned or past, else the start). Null when no entry is marked. */
export function highestEducationFields(
  entries: PathEntry[],
): { educationLevel: string; fieldOfStudy: string; graduationYear: number | null } | null {
  const highest = entries.find((entry) => entry.highest && (entry.title.trim() || entry.place.trim()));
  if (!highest) return null;
  const year = (value: string) => {
    const match = normalizeEntryDate(value).match(/\b(?:19|20)\d{2}\b/);
    return match ? Number(match[0]) : null;
  };
  return {
    educationLevel: highest.level || inferEducationLevel(highest.title),
    fieldOfStudy: highest.title.trim(),
    graduationYear: year(highest.end) ?? year(highest.start),
  };
}

/** Marks one study as the highest degree, or none when it already was. */
export function toggleHighest(entries: PathEntry[], key: string): PathEntry[] {
  const already = entries.find((entry) => entry.key === key)?.highest ?? false;
  return entries.map((entry) => ({ ...entry, highest: !already && entry.key === key }));
}

/** On a profile saved before studies could be marked, the study whose level
 * is the profile's declared one is the highest; the first such one wins. */
export function markDeclaredHighest(entries: PathEntry[], educationLevel: string): PathEntry[] {
  if (!educationLevel || entries.some((entry) => entry.highest)) return entries;
  const match = entries.find((entry) => (entry.level || inferEducationLevel(entry.title)) === educationLevel);
  return match ? entries.map((entry) => ({ ...entry, highest: entry.key === match.key })) : entries;
}

/** Whole years of work, counted from the jobs dated to the month, with the
 * overlapping periods counted once. Null when no job has exact dates, so a
 * value typed before stays as it was. */
export function experienceYears(entries: PathEntry[], today = new Date()): number | null {
  const now = today.getFullYear() * 12 + today.getMonth();
  const periods = entries
    .map((entry) => {
      const from = entryMonth(entry.start);
      const to = entry.end.trim() ? entryMonth(entry.end) : { month: now, exact: true };
      return from?.exact && to?.exact && to.month >= from.month ? [from.month, to.month + 1] : null;
    })
    .filter((period): period is number[] => period !== null)
    .sort((a, b) => a[0] - b[0]);
  if (periods.length === 0) return null;
  let months = 0;
  let [start, end] = periods[0];
  for (const [from, to] of periods.slice(1)) {
    if (from <= end) end = Math.max(end, to);
    else {
      months += end - start;
      [start, end] = [from, to];
    }
  }
  months += end - start;
  return Math.floor(months / 12);
}

/** The settings a personal experience happens in, offered as a list. The
 * person's own words go in "Autre". `code` says whether a link to source code
 * makes sense there; the examples follow the setting. */
export const PERSONAL_SETTINGS: { value: string; titleExample: string; itemExample: string; code: boolean }[] = [
  { value: "Projet personnel", titleExample: "Application de suivi de budget", itemExample: "Concevoir et publier l'application", code: true },
  { value: "Projet d'études", titleExample: "Étude de marché pour une PME", itemExample: "Mener 20 entretiens clients", code: true },
  { value: "Association", titleExample: "Trésorier du bureau des sports", itemExample: "Gérer un budget de 12 000 € sur l'année", code: false },
  { value: "Bénévolat", titleExample: "Bénévole aux Restos du cœur", itemExample: "Coordonner une équipe de 8 bénévoles", code: false },
  { value: "Sport", titleExample: "Capitaine de l'équipe de handball", itemExample: "Organiser les entraînements de la saison", code: false },
  { value: "Art et création", titleExample: "Exposition de photographie", itemExample: "Préparer une série de 15 tirages", code: false },
  { value: "Entrepreneuriat", titleExample: "Cofondateur d'une marque de vêtements", itemExample: "Lancer la boutique en ligne", code: true },
];

export const personalSetting = (place: string) => PERSONAL_SETTINGS.find((setting) => setting.value === place.trim()) ?? null;

/** A path date as a month the picker can show: "09/2024" and "2024-09" are
 * September 2024, "2024" is the year alone. Null for free text. */
export function pickerMonth(value: string): { year: number; month: number | null } | null {
  const normalized = normalizeEntryDate(value);
  const exact = normalized.match(/^(\d{4})-(\d{2})$/);
  if (exact) return { year: Number(exact[1]), month: Number(exact[2]) };
  return /^\d{4}$/.test(normalized) ? { year: Number(normalized), month: null } : null;
}

/** The form's way of writing a month: "09/2024", or "2024" for a year alone. */
export const monthText = (year: number, month: number | null) => (month ? `${String(month).padStart(2, "0")}/${year}` : String(year));

/** A typed date as a month count, for sorting and durations: `YYYY-MM` is
 * exact, a bare year counts as its last month, free text as the first year it
 * names. Null when there is no year at all. */
export function entryMonth(value: string): { month: number; exact: boolean } | null {
  const normalized = normalizeEntryDate(value);
  const exact = normalized.match(/^(\d{4})-(\d{2})$/);
  if (exact) return { month: Number(exact[1]) * 12 + Number(exact[2]) - 1, exact: true };
  const year = normalized.match(/\b(19|20)\d{2}\b/);
  return year ? { month: Number(year[0]) * 12 + 11, exact: false } : null;
}

/** How long an entry lasted, the way a CV says it ("6 mois", "1 an et 3 mois"),
 * when both ends are known to the month. An empty end means "until today". */
export function entryDuration(start: string, end: string, today = new Date()): string | null {
  const from = entryMonth(start);
  const to = end.trim() ? entryMonth(end) : { month: today.getFullYear() * 12 + today.getMonth(), exact: true };
  if (!from?.exact || !to?.exact || to.month < from.month) return null;
  const months = to.month - from.month + 1;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearText = years ? `${years} an${years > 1 ? "s" : ""}` : "";
  const monthText = rest ? `${rest} mois` : "";
  return [yearText, monthText].filter(Boolean).join(" et ");
}

/** True when the entry runs until today: a start and no end. */
export const isOngoing = (entry: Pick<PathEntry, "start" | "end">) => Boolean(entry.start.trim()) && !entry.end.trim();

/** Most recent first, the order of a CV: what is still going on, then by end,
 * then by start. An entry with no date keeps its place after the dated ones. */
export function sortByRecency(entries: PathEntry[]): PathEntry[] {
  const rank = (entry: PathEntry) => {
    const end = isOngoing(entry) ? Number.MAX_SAFE_INTEGER : (entryMonth(entry.end)?.month ?? entryMonth(entry.start)?.month ?? null);
    return { end, start: entryMonth(entry.start)?.month ?? null };
  };
  return entries
    .map((entry, index) => ({ entry, index, ...rank(entry) }))
    .sort((a, b) => {
      if (a.end === null || b.end === null) return a.end === b.end ? a.index - b.index : a.end === null ? 1 : -1;
      return b.end - a.end || (b.start ?? 0) - (a.start ?? 0) || a.index - b.index;
    })
    .map(({ entry }) => entry);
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
