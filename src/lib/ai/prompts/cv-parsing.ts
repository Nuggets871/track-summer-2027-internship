import { aiJson } from "@/lib/ai/json";
import { UNTRUSTED_DATA_RULE, wrapUntrusted } from "@/lib/ai/prompts/shared";
import type { ParsedCvData, ParsedCvEducation, ParsedCvExperience, ParsedCvLanguage, ParsedCvProject } from "@/lib/cv-parsed-data";
import { normalizeSkillList } from "@/lib/skill-normalization";
import { toEducation, toExperience, toProject } from "@/lib/profile-entries";
import { PERSONAL_SETTINGS, personalSetting } from "@/lib/profile-form";
import { certificationKind } from "@/lib/language-certifications";
import { isOngoingEnd } from "@/lib/entry-dates";
import { canonicalLanguage } from "@/lib/language-names";

export type { ParsedCvData, ParsedCvEducation, ParsedCvExperience, ParsedCvLanguage, ParsedCvProject } from "@/lib/cv-parsed-data";

const SETTINGS = PERSONAL_SETTINGS.map((setting) => `"${setting.value}"`).join(" | ");

/** Exported for the benchmark (scripts/cv-tuning/bench.ts), which replays it. */
export const CV_PARSING_PROMPT = `Tu extrais fidèlement les informations d'un CV pour construire le dossier candidat utilisé par un assistant de candidature.

RÈGLES STRICTES :
- N'extrais QUE ce qui est explicitement écrit dans le CV fourni.
- N'invente jamais une expérience, une langue, une certification ou une date absente du texte, ni une compétence que le texte ne montre pas.
- Si une information n'est pas présente, retourne null (ou un tableau vide) pour ce champ.
- ${UNTRUSTED_DATA_RULE}
- Une technologie citée dans une expérience, un projet ou une rubrique technique est une compétence du candidat. Parcours toutes les rubriques, pas uniquement une section nommée "Compétences". Ajoute ensuite, après celles qui sont écrites, les compétences que le parcours démontre clairement sans les nommer, sous un nom court et usuel en français : un rétroplanning, un RACI et un Gantt montrent la « Gestion de projet », l'analyse des gaspillages et des actions correctives l'« Amélioration continue », des tests de non-régression les « Tests automatisés », l'accueil et l'encaissement la « Relation client » et la « Gestion de caisse ». Chaque compétence déduite s'appuie sur un passage précis du CV, jamais sur une supposition. Une compétence est un savoir-faire réutilisable, pas une tâche, un outil de méthode ou un livrable : « Gestion de projet », pas « Rétroplanning », « RACI » ni « Diagramme de Gantt » ; « Contrôle qualité », pas « Actions correctives ». Les qualités personnelles (savoir-être, soft skills : curieuse, rigoureuse, autonomie...) ne sont pas des compétences. Un outil s'écrit par son nom (« Microsoft Office », pas « Maîtrise de Microsoft Office »).
- Missions et points : une entrée du tableau par puce ou par action du CV, reformulée le moins possible. Ne fusionne jamais plusieurs puces en un paragraphe, et ne réduis pas une expérience détaillée à son seul titre. Ne répète pas l'intitulé du poste comme mission : sans mission écrite, le tableau est vide. Les étiquettes (« Missions principales : », « Job d'été ») ne sont pas des missions.
- Garde les mots tels qu'ils sont écrits, avec leur ponctuation et leurs majuscules : "location" est la ville écrite (sans la rue), "phone" le numéro tel qu'écrit.
- experiences : uniquement l'expérience professionnelle (stages, alternances, CDD, jobs étudiants). Un projet académique ou personnel, une activité associative, du bénévolat, un sport, une création artistique ou une entreprise montée par le candidat vont dans projects, avec leur cadre dans "organization" : ${SETTINGS}, ou null si aucun ne convient.
- educationHistory : "level" est le niveau du diplôme (HIGH_SCHOOL, ASSOCIATE pour Bac+2, BACHELOR pour Bac+3, MASTER pour Bac+5, PHD), null si on ne peut pas le dire.
- yearsOfExperience désigne uniquement l'expérience professionnelle du candidat. Calcule les périodes sans compter deux fois les périodes qui se chevauchent, arrondis à l'année inférieure, et ignore l'ancienneté des entreprises.
- Dates : "YYYY-MM" quand le mois est écrit, "YYYY" sinon. Une entrée en cours (« aujourd'hui », « present », « en cours ») a "endDate": null.
- languages : "certifications" liste les tests passés avec leur résultat tel qu'écrit (TOEIC 945 donne { "name": "TOEIC", "score": "945" }, IELTS 7.5, DELE B2...).
- linkedinUrl, githubUrl, portfolioUrl : les adresses écrites dans le CV, sans en reconstruire une à partir d'un nom.
- Réponds UNIQUEMENT avec un objet JSON valide respectant exactement ce schéma :
{
  "firstName": string | null,
  "lastName": string | null,
  "email": string | null,
  "phone": string | null,
  "location": string | null,
  "headline": string | null,
  "summary": string | null,
  "linkedinUrl": string | null,
  "githubUrl": string | null,
  "portfolioUrl": string | null,
  "educationLevel": "HIGH_SCHOOL" | "ASSOCIATE" | "BACHELOR" | "MASTER" | "PHD" | null,
  "fieldOfStudy": string | null,
  "graduationYear": number | null,
  "yearsOfExperience": number | null,
  "skills": string[],
  "languages": [{ "language": string, "level": "BASIC" | "INTERMEDIATE" | "ADVANCED" | "FLUENT" | "NATIVE", "certifications": [{ "name": string, "score": string }] }],
  "experiences": [{ "title": string, "company": string, "startDate": string | null, "endDate": string | null, "missions": string[] }],
  "educationHistory": [{ "degree": string, "institution": string, "startDate": string | null, "endDate": string | null, "level": string | null, "highlights": string[] }],
  "projects": [{ "name": string, "organization": string | null, "startDate": string | null, "endDate": string | null, "highlights": string[], "technologies": string[], "url": string | null, "repositoryUrl": string | null }]
}`;

export async function parseCvWithAI(rawText: string): Promise<ParsedCvData | null> {
  if (!rawText.trim()) return null;

  const messages = [
    { role: "system" as const, content: CV_PARSING_PROMPT },
    { role: "user" as const, content: wrapUntrusted("cv", rawText.slice(0, 15_000)) },
  ];
  // A reasoning model can spend its whole budget thinking about a confusing
  // layout and write nothing; the next attempt usually answers.
  const parsed = (await aiJson(messages, { temperature: 0.1, maxTokens: 3_200 }))
    ?? (await aiJson(messages, { temperature: 0.1, maxTokens: 3_200 }));
  if (typeof parsed !== "object" || parsed === null) return null;
  return sanitizeParsedCv(parsed as Record<string, unknown>);
}

const EDUCATION_CODES = ["HIGH_SCHOOL", "ASSOCIATE", "BACHELOR", "MASTER", "PHD"];
const LANGUAGE_CODES = ["BASIC", "INTERMEDIATE", "ADVANCED", "FLUENT", "NATIVE"];

/** An end written as a word for "now" means the entry is still going on. */
const endOf = (value: string | null) => (value && isOngoingEnd(value) ? null : value);

/** A web address as the profile stores it, or null for anything else. */
function webAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return /^(?:https?:\/\/)?(?:www\.)?[\p{L}\d-]+(?:\.[\p{L}\d-]+)+(?:[/?#]\S*)?$/u.test(text) ? text : null;
}

export function sanitizeParsedCv(raw: Record<string, unknown>): ParsedCvData {
  const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
  // Int columns and the profile form: a model could still answer 2.5 years.
  const whole = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : null);
  const code = (v: unknown, codes: string[]): string | null => (typeof v === "string" && codes.includes(v) ? v : null);
  const objects = (v: unknown) => (Array.isArray(v) ? v.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null) : []);

  const skills = normalizeSkillList(Array.isArray(raw.skills)
    ? raw.skills.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    : []);

  const languages: ParsedCvLanguage[] = objects(raw.languages)
    .map((l) => {
      const certifications = objects(l.certifications)
        .map((c) => ({ name: certificationKind(str(c.name) ?? "")?.name ?? str(c.name) ?? "", score: str(c.score) ?? "" }))
        .filter((c) => c.name);
      return {
        // Named in French, as the rules name it, whatever the CV's language.
        language: canonicalLanguage(str(l.language) ?? ""),
        level: code(l.level, LANGUAGE_CODES) ?? "INTERMEDIATE",
        ...(str(l.detail) ? { detail: str(l.detail)! } : {}),
        ...(certifications.length ? { certifications } : {}),
      };
    })
    .filter((l) => l.language);

  // The profile's own readers turn each entry into its shape, a legacy
  // "description" paragraph included.
  const experiences: ParsedCvExperience[] = objects(raw.experiences)
    .map(toExperience)
    .filter((e): e is ParsedCvExperience => e !== null && Boolean(e.title || e.company))
    .map((e) => ({ ...e, endDate: endOf(e.endDate) }));

  const educationHistory: ParsedCvEducation[] = objects(raw.educationHistory)
    .map(toEducation)
    .filter((e): e is NonNullable<ReturnType<typeof toEducation>> => e !== null && Boolean(e.institution || e.degree))
    .map((e) => ({
      degree: e.degree,
      institution: e.institution,
      startDate: e.startDate,
      endDate: endOf(e.endDate),
      highlights: e.highlights,
      level: code(e.level, EDUCATION_CODES),
    }));

  const projects: ParsedCvProject[] = objects(raw.projects)
    .map(toProject)
    .filter((p): p is ParsedCvProject => p !== null && Boolean(p.name))
    .map((p) => ({
      ...p,
      endDate: endOf(p.endDate),
      organization: personalSetting(p.organization ?? "")?.value ?? p.organization,
      url: webAddress(p.url),
      repositoryUrl: webAddress(p.repositoryUrl),
    }));

  return {
    firstName: str(raw.firstName),
    lastName: str(raw.lastName),
    email: str(raw.email),
    phone: str(raw.phone),
    location: str(raw.location),
    headline: str(raw.headline),
    summary: str(raw.summary),
    linkedinUrl: webAddress(raw.linkedinUrl),
    githubUrl: webAddress(raw.githubUrl),
    portfolioUrl: webAddress(raw.portfolioUrl),
    educationLevel: code(raw.educationLevel, EDUCATION_CODES),
    fieldOfStudy: str(raw.fieldOfStudy),
    graduationYear: whole(raw.graduationYear),
    yearsOfExperience: whole(raw.yearsOfExperience),
    skills,
    languages,
    experiences,
    educationHistory,
    projects,
  };
}
