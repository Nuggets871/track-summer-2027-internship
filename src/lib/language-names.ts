/**
 * Language names as the profile writes them, in French whatever the CV's
 * language: "English" read by the model and "Anglais" read by the rules are
 * the same language, and a profile should not switch between the two.
 */
export const LANGUAGE_ALIASES: { canonical: string; aliases: string[] }[] = [
  { canonical: "Français", aliases: ["français", "francais", "french", "francais"] },
  { canonical: "Anglais", aliases: ["anglais", "english"] },
  { canonical: "Allemand", aliases: ["allemand", "german", "deutsch"] },
  { canonical: "Espagnol", aliases: ["espagnol", "spanish", "espanol"] },
  { canonical: "Italien", aliases: ["italien", "italian", "italiano"] },
  { canonical: "Mandarin", aliases: ["mandarin", "chinois", "chinese"] },
  { canonical: "Cantonais", aliases: ["cantonais", "cantonese"] },
  { canonical: "Arabe", aliases: ["arabe", "arabic"] },
  { canonical: "Portugais", aliases: ["portugais", "portuguese", "portugues"] },
  { canonical: "Néerlandais", aliases: ["néerlandais", "neerlandais", "dutch", "nederlands"] },
  { canonical: "Japonais", aliases: ["japonais", "japanese"] },
  { canonical: "Coréen", aliases: ["coreen", "korean"] },
  { canonical: "Russe", aliases: ["russe", "russian"] },
  { canonical: "Turc", aliases: ["turc", "turkish"] },
  { canonical: "Catalan", aliases: ["catalan"] },
  { canonical: "Gujarati", aliases: ["gujarati"] },
  { canonical: "Hindi", aliases: ["hindi"] },
  { canonical: "Polonais", aliases: ["polonais", "polish"] },
];

const fold = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** The profile's name for a language, or the label as written when unknown. */
export function canonicalLanguage(label: string): string {
  const key = fold(label);
  return LANGUAGE_ALIASES.find(({ canonical, aliases }) => [canonical, ...aliases].some((alias) => fold(alias) === key))?.canonical ?? label.trim();
}

/** A language's name in a document written in `language`: the profile keeps
 * "Anglais", a CV in English says "English". The English name is the alias
 * an English CV would use; an unknown language stays as the person wrote it. */
export function languageNameIn(name: string, language: "FR" | "EN"): string {
  if (language === "FR") return name;
  const entry = LANGUAGE_ALIASES.find(({ canonical }) => canonical === canonicalLanguage(name));
  const english = entry ? ENGLISH_NAMES[entry.canonical] : undefined;
  return english ?? name;
}

const ENGLISH_NAMES: Record<string, string> = {
  Français: "French",
  Anglais: "English",
  Allemand: "German",
  Espagnol: "Spanish",
  Italien: "Italian",
  Mandarin: "Mandarin",
  Cantonais: "Cantonese",
  Arabe: "Arabic",
  Portugais: "Portuguese",
  Néerlandais: "Dutch",
  Japonais: "Japanese",
  Coréen: "Korean",
  Russe: "Russian",
  Turc: "Turkish",
  Catalan: "Catalan",
  Gujarati: "Gujarati",
  Hindi: "Hindi",
  Polonais: "Polish",
};
