/**
 * The dates of a path entry as a document shows them.
 *
 * The profile stores "2024-09" for a month and "2024" for a year; an empty end
 * means the entry is still going on. Older rows and CV reads may still hold a
 * word for "now" ("Aujourd'hui", "Present"): it reads as ongoing too.
 *
 * No server import: shared by the CV builder, the AI dossier and tests.
 */

export type DocumentLanguage = "FR" | "EN";

const MONTHS: Record<DocumentLanguage, string[]> = {
  FR: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
  EN: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

const NOW: Record<DocumentLanguage, string> = { FR: "aujourd'hui", EN: "present" };

const ONGOING_WORD = /^(?:aujourd['’]hui|en cours|actuellement|à ce jour|present|current(?:ly)?|now|today|ongoing)$/i;

/** True for an end that says "still going": empty, or a word for now. */
export function isOngoingEnd(value: string | null | undefined): boolean {
  const text = value?.trim() ?? "";
  return !text || ONGOING_WORD.test(text);
}

/** "2024-09" as "sept. 2024" (or "Sep 2024"), a year as is, anything else
 * kept as the person wrote it. */
export function formatMonth(value: string | null | undefined, language: DocumentLanguage = "FR"): string | null {
  const text = value?.trim();
  if (!text || ONGOING_WORD.test(text)) return null;
  const month = text.match(/^(\d{4})-(\d{1,2})$/);
  if (month) {
    const name = MONTHS[language][Number(month[2]) - 1];
    return name ? `${name} ${month[1]}` : text;
  }
  const slash = text.match(/^(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const name = MONTHS[language][Number(slash[1]) - 1];
    return name ? `${name} ${slash[2]}` : text;
  }
  return text;
}

/**
 * The period of an entry: "sept. 2024 - mars 2025", "sept. 2024 - aujourd'hui",
 * "2023", or null when it has no date. A one-month entry (same start and end)
 * reads as that month alone.
 */
export function formatPeriod(
  start: string | null | undefined,
  end: string | null | undefined,
  language: DocumentLanguage = "FR",
): string | null {
  const from = formatMonth(start, language);
  const to = formatMonth(end, language);
  if (!from && !to) return null;
  if (!from) return to;
  if (to === from) return from;
  if (!to) return isOngoingEnd(end) ? `${from} - ${NOW[language]}` : from;
  return `${from} - ${to}`;
}
