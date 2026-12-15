import type { AppProfile } from "@/lib/data/profile";
import { EDUCATION_LEVELS, LANGUAGE_LEVELS, labelFor } from "@/lib/constants";
import { languageCertificationsText } from "@/lib/language-certifications";
import { formatPeriod } from "@/lib/entry-dates";

type ContextOptions = { includeContact?: boolean; includeCv?: boolean };

const day = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : null);
const months = (weeks: number | null | undefined) => (weeks ? Math.round((weeks / 52) * 12) : null);

export function availabilityLine(profile: AppProfile): string {
  const start = day(profile.availabilityStart);
  const end = day(profile.availabilityEnd);
  const minimum = months(profile.minDurationWeeks);
  const maximum = months(profile.maxDurationWeeks);
  const duration = minimum
    ? `${minimum} mois${maximum && maximum !== minimum ? ` (jusqu'à ${maximum} mois)` : maximum ? "" : " ou plus"}`
    : maximum
      ? `jusqu'à ${maximum} mois`
      : "non renseignée";
  return `Disponibilité : à partir du ${start ?? "(non renseigné)"}${end ? `, jusqu'au ${end}` : ""} ; durée souhaitée : ${duration}.`;
}

/**
 * One grounded, structured candidate dossier shared by every generative
 * workflow (tailored CV, cover letter, interview prep, CV review).
 *
 * It is written for a model: plain labels rather than stored codes ("Master /
 * MBA (Bac+5)", not MASTER), readable periods, and every mission the person
 * wrote, one per line. The entries keep the order the person chose on the
 * profile, which is the order they want to be read in.
 */
export function buildProfileContext(profile: AppProfile, options: ContextOptions = {}): string {
  const level = profile.educationLevel ? labelFor(EDUCATION_LEVELS, profile.educationLevel) : null;
  const lines: string[] = [
    "DOSSIER CANDIDAT · SOURCE DE VÉRITÉ",
    "Le candidat a relu et corrigé ce dossier lui-même. Les listes sont dans l'ordre qu'il a choisi.",
    `Identité : ${[profile.firstName, profile.lastName].filter(Boolean).join(" ") || "non renseignée"}`,
    `Titre : ${profile.headline ?? "non renseigné"}`,
    `Localisation : ${profile.location ?? "non renseignée"}`,
    `Présentation : ${profile.summary ?? "non renseignée"}`,
    `Plus haut diplôme : ${[level, profile.fieldOfStudy, profile.graduationYear ? `obtenu ou prévu en ${profile.graduationYear}` : null].filter(Boolean).join(" · ") || "non renseigné"}`,
    `Expérience professionnelle : ${profile.yearsOfExperience} an(s), calculé(s) à partir des expériences datées`,
    `Compétences : ${profile.skills.join(", ") || "non renseignées"}`,
    `Langues : ${
      profile.languages
        .map((language) => {
          const details = [labelFor(LANGUAGE_LEVELS, language.level), language.detail, languageCertificationsText(language)].filter(Boolean);
          return `${language.language} (${details.join(", ")})`;
        })
        .join(", ") || "non renseignées"
    }`,
    availabilityLine(profile),
    `Notes de disponibilité : ${profile.availabilityNote ?? "aucune"}`,
    `Droit au travail / visa : ${profile.workAuthorization ?? "non renseigné"}`,
  ];

  if (options.includeContact) {
    lines.push(`Email : ${profile.email ?? "non renseigné"}`, `Téléphone : ${profile.phone ?? "non renseigné"}`);
  }
  lines.push(
    `LinkedIn : ${profile.linkedinUrl ?? "non renseigné"}`,
    `GitHub : ${profile.githubUrl ?? "non renseigné"}`,
    `Portfolio : ${profile.portfolioUrl ?? "non renseigné"}`,
  );

  // Each entry lists every mission the person wrote, one per line: it is a
  // catalogue to choose from for the offer, not a text to copy whole.
  const items = (list: string[], none: string) => (list.length ? list.map((item) => `  • ${item}`) : [`  ${none}`]);
  const period = (start: string | null, end: string | null) => formatPeriod(start, end) ?? "dates non renseignées";

  lines.push("", "EXPÉRIENCES PROFESSIONNELLES");
  if (profile.experiences.length === 0) lines.push("Aucune expérience renseignée.");
  for (const experience of profile.experiences) {
    lines.push(
      `- ${[experience.title, experience.company].filter(Boolean).join(" · ")} (${period(experience.startDate, experience.endDate)})`,
      ...items(experience.missions, "Missions non renseignées."),
    );
  }

  lines.push("", "FORMATION");
  if (profile.educationHistory.length === 0) lines.push("Aucune formation détaillée renseignée.");
  for (const education of profile.educationHistory) {
    const marks = [
      education.highest ? "plus haut diplôme" : null,
      education.level ? labelFor(EDUCATION_LEVELS, education.level) : null,
    ].filter(Boolean);
    lines.push(
      `- ${[education.degree, education.institution].filter(Boolean).join(" · ")} (${period(education.startDate, education.endDate)})${marks.length ? ` [${marks.join(", ")}]` : ""}`,
      ...items(education.highlights, "Détails non renseignés."),
    );
  }

  lines.push("", "EXPÉRIENCES PERSONNELLES (projets, associatif, bénévolat, sport...)");
  if (profile.projects.length === 0) lines.push("Aucune expérience personnelle renseignée.");
  for (const project of profile.projects) {
    const dates = project.startDate || project.endDate ? ` (${period(project.startDate, project.endDate)})` : "";
    lines.push(
      `- ${project.name}${project.organization ? ` · cadre : ${project.organization}` : ""}${dates}`,
      ...items(project.highlights, "Détails non renseignés."),
      ...(project.technologies.length ? [`  Compétences mobilisées : ${project.technologies.join(", ")}`] : []),
      ...(project.url ? [`  Lien : ${project.url}`] : []),
      ...(project.repositoryUrl ? [`  Code source : ${project.repositoryUrl}`] : []),
    );
  }

  if (options.includeCv && profile.cvRawText) {
    lines.push(
      "",
      "TEXTE BRUT DU CV IMPORTÉ (plus ancien que le dossier : en cas de différence, le dossier ci-dessus fait foi, et ce que le candidat en a retiré ne doit pas revenir)",
      profile.cvRawText,
    );
  }
  return lines.join("\n");
}
