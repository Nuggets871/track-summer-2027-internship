/**
 * The three kinds of entry a profile's path holds (jobs, studies, personal
 * experiences), as they are stored in the User row's JSON columns.
 *
 * Each entry carries a list of short items rather than one paragraph: a job
 * lists its missions, a study or a personal experience what was done there.
 * The person can write many of them; the CV built for an offer keeps only the
 * ones that matter for it (see src/lib/cv-selection.ts and the CV prompt).
 *
 * Older rows, the CV readers and the backups still speak of a `description`
 * paragraph. Every reader goes through the functions below, which turn that
 * paragraph into items, one per line, so no migration of the stored JSON is
 * needed: the next save writes the new shape.
 *
 * No Prisma import here: the profile form, a client component, uses it too.
 */

export type ProfileExperience = {
  title: string;
  company: string;
  startDate: string | null;
  endDate: string | null;
  missions: string[];
};

export type ProfileEducation = {
  degree: string;
  institution: string;
  startDate: string | null;
  endDate: string | null;
  highlights: string[];
  /** One of EDUCATION_LEVELS' values, null when it has no equivalent. */
  level?: string | null;
  /** The one study the person marked as their highest degree. */
  highest?: boolean;
};

/** A personal experience: a project, an association, volunteering, a sport. */
export type ProfileProject = {
  name: string;
  /** Where it happened: an association, a course, on one's own. */
  organization: string | null;
  startDate: string | null;
  endDate: string | null;
  highlights: string[];
  technologies: string[];
  url: string | null;
  repositoryUrl: string | null;
};

/** Enough for anyone's real list, and a bound on what one save can store. */
export const MAX_ENTRY_ITEMS = 40;
export const MAX_ENTRY_ITEM_LENGTH = 600;

// Bullet marks a CV or a pasted list starts its lines with: hyphen, bullet,
// middle dot, small squares and circles, en and em dashes, asterisk, arrow.
const BULLET_MARK = /^\s*(?:[-*•·▪▫◦–—→>]+|\d{1,2}[.)])\s*/;

/** A paragraph or a pasted list, as items: one per line, bullet marks and
 * numbering removed, blank and repeated lines dropped. */
export function splitIntoItems(text: string | null | undefined): string[] {
  if (!text) return [];
  return cleanItems(text.replace(/\r\n?/g, "\n").split("\n"));
}

/** Trims, strips bullet marks, drops blanks and repeats, and caps the list. */
export function cleanItems(items: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const text = item.replace(BULLET_MARK, "").replace(/\s+/g, " ").trim().slice(0, MAX_ENTRY_ITEM_LENGTH);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    kept.push(text);
    if (kept.length === MAX_ENTRY_ITEMS) break;
  }
  return kept;
}

type Loose = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const textOrNull = (value: unknown): string | null => text(value) || null;

/** The items of a stored or incoming entry: its list when it has one, else
 * its legacy `description` paragraph split into lines. */
function itemsOf(raw: Loose, key: "missions" | "highlights"): string[] {
  if (Array.isArray(raw[key])) return cleanItems(raw[key] as unknown[]);
  return splitIntoItems(typeof raw.description === "string" ? raw.description : null);
}

const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);

export function toExperience(raw: unknown): ProfileExperience | null {
  if (!isObject(raw)) return null;
  return {
    title: text(raw.title),
    company: text(raw.company),
    startDate: textOrNull(raw.startDate),
    endDate: textOrNull(raw.endDate),
    missions: itemsOf(raw, "missions"),
  };
}

export function toEducation(raw: unknown): ProfileEducation | null {
  if (!isObject(raw)) return null;
  return {
    degree: text(raw.degree),
    institution: text(raw.institution),
    startDate: textOrNull(raw.startDate),
    endDate: textOrNull(raw.endDate),
    highlights: itemsOf(raw, "highlights"),
    level: textOrNull(raw.level),
    highest: raw.highest === true,
  };
}

export function toProject(raw: unknown): ProfileProject | null {
  if (!isObject(raw)) return null;
  return {
    name: text(raw.name),
    organization: textOrNull(raw.organization),
    startDate: textOrNull(raw.startDate),
    endDate: textOrNull(raw.endDate),
    highlights: itemsOf(raw, "highlights"),
    technologies: Array.isArray(raw.technologies) ? cleanItems(raw.technologies) : [],
    url: textOrNull(raw.url),
    repositoryUrl: textOrNull(raw.repositoryUrl),
  };
}

function readList<T>(json: string | null | undefined, convert: (raw: unknown) => T | null): T[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(convert).filter((entry): entry is T => entry !== null);
  } catch {
    return [];
  }
}

export const readExperiences = (json: string | null | undefined) => readList(json, toExperience);
export const readEducations = (json: string | null | undefined) => readList(json, toEducation);
export const readProjects = (json: string | null | undefined) => readList(json, toProject);
