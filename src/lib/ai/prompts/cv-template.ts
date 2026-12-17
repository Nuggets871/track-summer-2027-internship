import { aiJson } from "@/lib/ai/json";
import { NEVER_INVENT_RULE, UNTRUSTED_DATA_RULE, wrapUntrusted } from "@/lib/ai/prompts/shared";
import type { CvLanguage } from "@/lib/ai/prompts/cv-generation";
import type { TemplateParagraph } from "@/lib/docx-template";

/**
 * The candidate's own Word CV, adapted to one offer without leaving its
 * layout: the model receives the paragraphs cut in segments of one formatting,
 * and answers with new words for the same segments, or takes a line out.
 */

const SYSTEM_PROMPT = `Tu adaptes le CV d'un candidat à une offre de stage précise. Le CV est son propre document Word, dont la mise en page doit rester identique : tu ne changes que les mots.

Le CV t'est donné paragraphe par paragraphe. Chaque paragraphe a un "id" et une liste de "segments" : un segment est un morceau de texte d'une seule mise en forme (par exemple l'intitulé en gras, puis les dates en gris après une tabulation).

RÈGLE ABSOLUE : ${NEVER_INVENT_RULE} Les sources sont le CV lui-même et le dossier candidat structuré. Le dossier est la version la plus récente : en cas de différence, il fait foi.

${UNTRUSTED_DATA_RULE}

CE QUE TU PEUX FAIRE :
- Reformuler une puce ou une phrase pour mettre en avant ce qui sert l'offre, en reprenant les mots de l'offre quand le candidat possède vraiment la compétence.
- Remplacer une puce peu utile pour l'offre par une autre réalisation de la même expérience, prise dans le dossier.
- Adapter le titre ou l'accroche du CV à l'offre.
- Réordonner les éléments d'une ligne de compétences pour mettre en tête ceux que l'offre demande.
- Retirer une ligne sans intérêt pour l'offre (une puce, un centre d'intérêt) avec "remove": true. Ne retire jamais un titre de rubrique, ni la seule ligne d'une expérience ou d'une formation.

CE QUE TU NE CHANGES PAS :
- Le nom, les coordonnées, les liens, les titres de rubrique, les noms d'entreprise, d'école et de diplôme, les dates et les lieux. Seule exception : la traduction, si la langue demandée n'est pas celle du CV.
- La structure : l'ordre des paragraphes et le rôle de chaque segment. Le segment en gras qui porte l'intitulé reste l'intitulé, celui des dates reste les dates.

MISE EN PAGE (IMPÉRATIF) :
- Pour un paragraphe modifié, renvoie exactement autant de segments qu'il en a, dans le même ordre. Un segment vide reste vide, un espace de début ou de fin reste à sa place.
- Garde la longueur de chaque segment à 20 % près : un texte plus long ferait déborder la ligne ou la page.

STYLE : aucun tiret cadratin ni demi-cadratin, pas de formule creuse, des verbes d'action et des faits précis, comme le reste du CV.

Ne renvoie que les paragraphes que tu changes. Réponds UNIQUEMENT avec un objet JSON valide de cette forme :
{ "paragraphs": [ { "id": number, "segments": string[] } | { "id": number, "remove": true } ] }`;

export type CvTemplateInput = {
  paragraphs: TemplateParagraph[];
  companyName: string;
  title: string;
  jobDescription: string | null;
  matchedSkills: string[];
  profileSummary: string;
  language: CvLanguage;
};

/** The adapted words per paragraph id: new segments, or null to take it out. */
export type CvTemplateChanges = Map<number, string[] | null>;

/** Asks the model for the changes; null when the AI is unavailable. */
export async function adaptCvTemplate(input: CvTemplateInput): Promise<CvTemplateChanges | null> {
  const languageInstruction =
    input.language === "EN" ? "The CV must be entirely in English: translate every paragraph that is not." : "Le CV doit être entièrement en français : traduis tout paragraphe qui ne l'est pas.";
  const parsed = await aiJson(
    [
      { role: "system", content: `${SYSTEM_PROMPT}\n${languageInstruction}` },
      {
        role: "user",
        content: `ENTREPRISE : ${input.companyName}
POSTE : ${input.title}
DESCRIPTION DE L'OFFRE :
${wrapUntrusted("job_description", input.jobDescription ?? "non précisée")}

Compétences du candidat qui correspondent à l'offre : ${input.matchedSkills.join(", ") || "non précisées"}

DOSSIER CANDIDAT STRUCTURÉ :
${wrapUntrusted("profile", input.profileSummary.slice(0, 8_000))}

CV DU CANDIDAT (paragraphes et segments) :
${wrapUntrusted("cv", JSON.stringify(input.paragraphs))}

Adapte ce CV à l'offre.`,
      },
    ],
    { temperature: 0.3, maxTokens: 4_000 },
  );
  if (typeof parsed !== "object" || parsed === null) return null;
  return sanitizeTemplateChanges(parsed, input.paragraphs);
}

/** Keeps only valid changes to paragraphs that exist, and cleans the words. */
export function sanitizeTemplateChanges(raw: unknown, paragraphs: TemplateParagraph[]): CvTemplateChanges {
  const changes: CvTemplateChanges = new Map();
  const list = (raw as { paragraphs?: unknown }).paragraphs;
  if (!Array.isArray(list)) return changes;
  const known = new Map(paragraphs.map((paragraph) => [paragraph.id, paragraph]));
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const record = item as Record<string, unknown>;
    const paragraph = typeof record.id === "number" ? known.get(record.id) : undefined;
    if (!paragraph) continue;
    if (record.remove === true) {
      changes.set(paragraph.id, null);
      continue;
    }
    if (!Array.isArray(record.segments) || !record.segments.every((segment) => typeof segment === "string")) continue;
    const segments = (record.segments as string[]).map((segment) => segment.replace(/[–—]/g, "-").replace(/[\r\n]+/g, " "));
    if (segments.join("") !== paragraph.segments.join("")) changes.set(paragraph.id, segments);
  }
  return changes;
}
