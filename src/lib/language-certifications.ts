import type { LanguageCertification, ProfileLanguage } from "@/lib/job-matching";

/**
 * The language certificates recruiters ask for, with the scale of their
 * score when it is a number. `languages` lists the languages a certificate
 * is about, so the form offers the right ones first.
 *
 * No Prisma or server import: the profile form uses it too.
 */
export type CertificationKind = {
  name: string;
  languages: string[];
  /** The best possible score, when the result is a number. */
  max?: number;
  /** What a result looks like, shown in the empty score field. */
  example: string;
};

export const LANGUAGE_CERTIFICATIONS: CertificationKind[] = [
  { name: "TOEIC", languages: ["Anglais"], max: 990, example: "945" },
  { name: "TOEFL iBT", languages: ["Anglais"], max: 120, example: "105" },
  { name: "IELTS", languages: ["Anglais"], max: 9, example: "7.5" },
  { name: "Cambridge English", languages: ["Anglais"], example: "C1 Advanced" },
  { name: "Linguaskill", languages: ["Anglais"], example: "B2" },
  { name: "Duolingo English Test", languages: ["Anglais"], max: 160, example: "125" },
  { name: "Bright", languages: ["Anglais", "Espagnol", "Allemand", "Italien"], max: 5, example: "4" },
  { name: "DELE", languages: ["Espagnol"], example: "B2" },
  { name: "SIELE", languages: ["Espagnol"], max: 1000, example: "720" },
  { name: "Goethe-Zertifikat", languages: ["Allemand"], example: "B2" },
  { name: "TestDaF", languages: ["Allemand"], example: "TDN 4" },
  { name: "CILS", languages: ["Italien"], example: "B2" },
  { name: "DELF / DALF", languages: ["Français"], example: "C1" },
  { name: "TCF", languages: ["Français"], max: 699, example: "520" },
  { name: "HSK", languages: ["Mandarin", "Chinois"], example: "HSK 4" },
  { name: "JLPT", languages: ["Japonais"], example: "N2" },
  { name: "TOPIK", languages: ["Coréen"], example: "Niveau 4" },
];

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

export const certificationKind = (name: string) =>
  LANGUAGE_CERTIFICATIONS.find((kind) => fold(kind.name) === fold(name)) ?? null;

/** The certificates of a language first, then the others, for the picker. */
export function certificationsFor(language: string): { suggested: CertificationKind[]; others: CertificationKind[] } {
  const target = fold(language);
  const suggested = LANGUAGE_CERTIFICATIONS.filter((kind) => kind.languages.some((item) => fold(item) === target));
  return { suggested, others: LANGUAGE_CERTIFICATIONS.filter((kind) => !suggested.includes(kind)) };
}

/** "TOEIC 945/990", "DELE B2", or the name alone when no score was given. */
export function certificationText({ name, score }: LanguageCertification): string {
  const trimmed = score.trim();
  if (!trimmed) return name;
  const max = certificationKind(name)?.max;
  return max && /^\d+(?:[.,]\d+)?$/.test(trimmed) ? `${name} ${trimmed}/${max}` : `${name} ${trimmed}`;
}

/** The certificates of a language, as one short phrase for a CV or a prompt. */
export function languageCertificationsText(language: Pick<ProfileLanguage, "certifications">): string {
  return (language.certifications ?? [])
    .filter((certification) => certification.name.trim())
    .map(certificationText)
    .join(", ");
}
