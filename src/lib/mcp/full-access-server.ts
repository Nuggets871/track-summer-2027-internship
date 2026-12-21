import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { textResult, errorResult } from "@/lib/mcp/results";
import {
  DOCUMENT_CATEGORIES,
  deleteApplicationTool,
  deleteDocumentTool,
  getDraftingContextTool,
  listDocumentsTool,
  recalculateCompatibilityTool,
  restoreApplicationTool,
  saveCompatibilityTool,
  saveCoverLetterTool,
  saveCvTool,
  setReferenceCoverLetterTool,
  setSpontaneousMessageReferenceTool,
  updateApplicationTool,
  updateCandidateProfileTool,
  updateSearchPreferencesTool,
  uploadDocumentTool,
  type ProfilePatch,
} from "@/lib/mcp/full-access-tools";

/**
 * The tools a full-access connection adds to the standard ones (see
 * full-access-tools.ts for what they do and what stays out of reach). The
 * schemas here only describe the shapes to the assistant; the actions behind
 * them validate everything again.
 */

const date = z.string().describe("Date ISO, AAAA-MM-JJ");
const nullableText = z.string().nullable().optional();

const experience = z.object({
  title: z.string(),
  company: z.string(),
  startDate: z.string().nullable().describe("AAAA-MM ou AAAA-MM-JJ"),
  endDate: z.string().nullable().describe("null si en cours"),
  missions: z.array(z.string()).describe("Une mission ou réalisation par ligne"),
});

const education = z.object({
  institution: z.string(),
  degree: z.string(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  highlights: z.array(z.string()),
  level: z.string().nullable().optional().describe("HIGH_SCHOOL, ASSOCIATE, BACHELOR, MASTER, PHD"),
  highest: z.boolean().optional().describe("true pour le diplôme le plus élevé"),
});

const project = z.object({
  name: z.string(),
  organization: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  highlights: z.array(z.string()),
  technologies: z.array(z.string()),
  url: z.string().nullable(),
  repositoryUrl: z.string().nullable(),
});

const language = z.object({
  language: z.string(),
  level: z.string().describe("NATIVE, FLUENT, ADVANCED, INTERMEDIATE, BASIC"),
  detail: z.string().nullable().optional(),
  certifications: z.array(z.object({ name: z.string(), score: z.string() })).optional(),
});

const cvEntry = z.object({
  id: z.string().optional(),
  heading: z.string(),
  meta: z.string().nullable().optional(),
  bullets: z.array(z.string()),
  tags: z.array(z.string()).optional(),
});

const cvContent = z.object({
  headline: z.string().nullable(),
  summary: z.string().nullable(),
  sections: z.array(z.object({ id: z.string().optional(), title: z.string(), entries: z.array(cvEntry) })),
});

export function registerFullAccessTools(server: McpServer) {
  // --- Profile -------------------------------------------------------------

  server.registerTool(
    "updateCandidateProfile",
    {
      description:
        "ACCÈS COMPLET. Modifie le profil candidat. Seuls les champs fournis changent ; une liste fournie (experiences, educationHistory, projects, languages, skills) remplace la liste existante : lis d'abord getCandidateProfile pour la compléter plutôt que l'écraser. addSkills / removeSkills ajoutent ou retirent des compétences sans renvoyer toute la liste. L'email de connexion ne se change jamais ici. Ne modifie le profil qu'avec l'accord explicite de l'utilisateur sur ce qui change.",
      inputSchema: z.object({
        firstName: nullableText,
        lastName: nullableText,
        phone: nullableText,
        location: nullableText,
        headline: nullableText,
        summary: nullableText,
        linkedinUrl: nullableText,
        githubUrl: nullableText,
        portfolioUrl: nullableText,
        educationLevel: nullableText.describe("HIGH_SCHOOL, ASSOCIATE, BACHELOR, MASTER, PHD"),
        fieldOfStudy: nullableText,
        graduationYear: z.number().int().nullable().optional(),
        yearsOfExperience: z.number().int().min(0).optional(),
        experiences: z.array(experience).optional(),
        educationHistory: z.array(education).optional(),
        projects: z.array(project).optional(),
        skills: z.array(z.string()).optional(),
        addSkills: z.array(z.string()).optional(),
        removeSkills: z.array(z.string()).optional(),
        languages: z.array(language).optional(),
        workAuthorization: nullableText,
        availabilityNote: nullableText,
        availabilityStart: date.nullable().optional(),
        availabilityEnd: date.nullable().optional(),
        minDurationWeeks: z.number().int().positive().nullable().optional(),
        maxDurationWeeks: z.number().int().positive().nullable().optional(),
      }),
    },
    async (patch) => {
      try {
        return textResult(await updateCandidateProfileTool(patch as ProfilePatch));
      } catch (error) {
        return errorResult("Modification du profil impossible", error);
      }
    },
  );

  server.registerTool(
    "setReferenceCoverLetter",
    {
      description:
        "ACCÈS COMPLET. Remplace la lettre de référence (une ancienne lettre de l'utilisateur qui donne sa voix aux nouvelles). Un texte vide la retire.",
      inputSchema: z.object({ text: z.string().max(50_000) }),
    },
    async ({ text }) => {
      try {
        return textResult(await setReferenceCoverLetterTool(text));
      } catch (error) {
        return errorResult("Enregistrement impossible", error);
      }
    },
  );

  server.registerTool(
    "setSpontaneousMessageReference",
    {
      description:
        "ACCÈS COMPLET. Remplace le mail modèle de candidature spontanée (un mail que l'utilisateur a vraiment envoyé : son ton, sa longueur et sa structure guident generateSpontaneousMessage). Un texte vide le retire.",
      inputSchema: z.object({ text: z.string().max(20_000) }),
    },
    async ({ text }) => {
      try {
        return textResult(await setSpontaneousMessageReferenceTool(text));
      } catch (error) {
        return errorResult("Enregistrement impossible", error);
      }
    },
  );

  server.registerTool(
    "updateSearchPreferences",
    {
      description:
        "ACCÈS COMPLET. Modifie les préférences de recherche : pays et secteurs visés (listes remplacées), période de recherche, délai de relance automatique, délais d'alerte. Seuls les champs fournis changent.",
      inputSchema: z.object({
        preferredCountries: z.array(z.string()).optional(),
        preferredSectors: z.array(z.string()).optional(),
        searchPeriodStart: date.nullable().optional(),
        searchPeriodEnd: date.nullable().optional(),
        followUpRuleDays: z.number().int().min(1).optional().describe("Jours avant la relance d'une candidature envoyée"),
        staleOpportunityDays: z.number().int().min(1).optional(),
        deadlineWarningDays: z.number().int().min(0).optional(),
      }),
    },
    async (patch) => {
      try {
        return textResult(await updateSearchPreferencesTool(patch));
      } catch (error) {
        return errorResult("Modification impossible", error);
      }
    },
  );

  // --- Applications ----------------------------------------------------------

  server.registerTool(
    "updateApplication",
    {
      description:
        "ACCÈS COMPLET. Modifie les informations d'une candidature suivie : poste, entreprise, lieu, URL, dates, durée, salaire, prochaine action, notes, notes de préparation d'entretien. Seuls les champs fournis changent ; notes remplace les notes existantes (pour ajouter une ligne, préfère appendApplicationNote). Pour le statut, utilise setApplicationStatus.",
      inputSchema: z.object({
        applicationId: z.string(),
        title: z.string().min(1).optional(),
        companyName: z.string().min(1).optional(),
        countryName: nullableText,
        city: nullableText,
        remotePossible: z.boolean().optional(),
        jobUrl: nullableText,
        source: nullableText,
        deadline: date.nullable().optional(),
        potentialStartDate: date.nullable().optional(),
        durationMonths: z.number().int().nullable().optional(),
        salaryAmount: z.number().nullable().optional(),
        salaryCurrency: nullableText,
        appliedAt: date.nullable().optional(),
        nextAction: nullableText,
        nextActionDate: date.nullable().optional(),
        notes: nullableText,
        interviewPrepNotes: nullableText,
      }),
    },
    async ({ applicationId, ...fields }) => {
      try {
        return textResult(await updateApplicationTool(applicationId, fields));
      } catch (error) {
        return errorResult("Modification impossible", error);
      }
    },
  );

  server.registerTool(
    "deleteApplication",
    {
      description:
        "ACCÈS COMPLET. Met une candidature à la corbeille, d'où l'utilisateur peut la restaurer pendant 30 jours (restoreApplication aussi). Demande toujours confirmation à l'utilisateur avant.",
      inputSchema: z.object({ applicationId: z.string() }),
    },
    async ({ applicationId }) => {
      try {
        return textResult(await deleteApplicationTool(applicationId));
      } catch (error) {
        return errorResult("Suppression impossible", error);
      }
    },
  );

  server.registerTool(
    "restoreApplication",
    {
      description: "ACCÈS COMPLET. Sort une candidature de la corbeille.",
      inputSchema: z.object({ applicationId: z.string() }),
    },
    async ({ applicationId }) => {
      try {
        return textResult(await restoreApplicationTool(applicationId));
      } catch (error) {
        return errorResult("Restauration impossible", error);
      }
    },
  );

  // --- Writing with the assistant's own AI -------------------------------------

  server.registerTool(
    "getDraftingContext",
    {
      description:
        "ACCÈS COMPLET. Tout ce qu'il faut pour écrire toi-même le CV et la lettre d'une candidature : l'offre, le texte du CV de l'utilisateur, sa lettre de référence (sa voix), la lettre et le CV actuels, et le format attendu du CV. À appeler avant saveCoverLetter et saveCv.",
      inputSchema: z.object({ applicationId: z.string() }),
    },
    async ({ applicationId }) => {
      try {
        return textResult(await getDraftingContextTool(applicationId));
      } catch (error) {
        return errorResult("Lecture impossible", error);
      }
    },
  );

  server.registerTool(
    "saveCoverLetter",
    {
      description:
        "ACCÈS COMPLET. Enregistre une lettre de motivation que TU as écrite (sans passer par l'IA de l'application). La version précédente reste dans l'historique. Renvoie les liens d'export PDF/DOCX. N'invente aucune expérience : appuie-toi sur getDraftingContext.",
      inputSchema: z.object({
        applicationId: z.string(),
        content: z.string().min(1).max(20_000).describe("Texte complet de la lettre, paragraphes séparés par une ligne vide"),
        language: z.enum(["FR", "EN"]).optional(),
      }),
    },
    async ({ applicationId, content, language }) => {
      try {
        return textResult(await saveCoverLetterTool(applicationId, content, language));
      } catch (error) {
        return errorResult("Enregistrement impossible", error);
      }
    },
  );

  server.registerTool(
    "saveCv",
    {
      description:
        "ACCÈS COMPLET. Enregistre un CV adapté que TU as écrit (sans passer par l'IA de l'application), dans le format structuré de l'app. fitToOnePage raccourcit le CV pour tenir sur une page. Renvoie les liens d'export PDF/DOCX. N'invente aucune expérience : appuie-toi sur getDraftingContext.",
      inputSchema: z.object({
        applicationId: z.string(),
        content: cvContent,
        language: z.enum(["FR", "EN"]).optional(),
        fitToOnePage: z.boolean().optional(),
      }),
    },
    async ({ applicationId, content, language, fitToOnePage }) => {
      try {
        return textResult(await saveCvTool(applicationId, content, { language, fitToOnePage }));
      } catch (error) {
        return errorResult("Enregistrement impossible", error);
      }
    },
  );

  // --- Compatibility ------------------------------------------------------------

  server.registerTool(
    "saveCompatibility",
    {
      description:
        "ACCÈS COMPLET. Enregistre TA propre estimation de compatibilité entre le profil et l'offre, affichée dans la carte Compatibilité de la candidature à la place de celle de l'application. Compare l'offre (getDraftingContext ou getApplicationPack) au profil (getCandidateProfile). factors détaille le score par critère (value 0-100, weight en %). Sois honnête : un score bas est utile.",
      inputSchema: z.object({
        applicationId: z.string(),
        matchScore: z.number().min(0).max(100),
        eligibilityStatus: z.enum(["LIKELY_ELIGIBLE", "POSSIBLY_NOT_ELIGIBLE", "UNCLEAR"]),
        recommendation: z.string().min(1).max(1_000),
        strengths: z.array(z.string()).optional(),
        watchouts: z.array(z.string()).optional(),
        missingSkills: z.array(z.string()).optional(),
        eligibilityNotes: z.array(z.string()).optional(),
        requiredSkills: z.array(z.string()).optional(),
        requiredLanguages: z.array(z.string()).optional(),
        factors: z
          .array(z.object({ key: z.string(), label: z.string(), value: z.number().min(0).max(100), weight: z.number().min(0).max(100) }))
          .optional(),
        offerText: z.string().optional().describe("Texte de l'offre, si l'application ne l'a pas encore"),
      }),
    },
    async ({ applicationId, ...estimate }) => {
      try {
        return textResult(await saveCompatibilityTool(applicationId, estimate));
      } catch (error) {
        return errorResult("Enregistrement impossible", error);
      }
    },
  );

  server.registerTool(
    "recalculateCompatibility",
    {
      description:
        "ACCÈS COMPLET. Recalcule le score avec les règles de l'application (sans IA), à partir des exigences enregistrées et du profil actuel. Utile après une modification du profil.",
      inputSchema: z.object({ applicationId: z.string() }),
    },
    async ({ applicationId }) => {
      try {
        return textResult(await recalculateCompatibilityTool(applicationId));
      } catch (error) {
        return errorResult("Recalcul impossible", error);
      }
    },
  );

  // --- Documents -------------------------------------------------------------------

  server.registerTool(
    "listDocuments",
    {
      description: "ACCÈS COMPLET. Liste les documents déposés (CV, relevés, portfolio...), tous ou ceux d'une candidature.",
      inputSchema: z.object({ applicationId: z.string().optional() }),
    },
    async ({ applicationId }) => {
      try {
        return textResult(await listDocumentsTool(applicationId));
      } catch (error) {
        return errorResult("Lecture impossible", error);
      }
    },
  );

  server.registerTool(
    "uploadDocument",
    {
      description:
        "ACCÈS COMPLET. Dépose un fichier sur une candidature : text pour un fichier texte (.txt, .md), base64 pour un PDF, Word ou une image. 5 Mo maximum.",
      inputSchema: z.object({
        applicationId: z.string(),
        fileName: z.string().min(1).max(120).describe("Avec son extension : .pdf, .docx, .txt, .md, .png, .jpg"),
        category: z.enum(DOCUMENT_CATEGORIES),
        text: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
      }),
    },
    async (input) => {
      try {
        return textResult(await uploadDocumentTool(input));
      } catch (error) {
        return errorResult("Dépôt impossible", error);
      }
    },
  );

  server.registerTool(
    "deleteDocument",
    {
      description: "ACCÈS COMPLET. Supprime un document déposé. Demande confirmation à l'utilisateur avant.",
      inputSchema: z.object({ documentId: z.string() }),
    },
    async ({ documentId }) => {
      try {
        return textResult(await deleteDocumentTool(documentId));
      } catch (error) {
        return errorResult("Suppression impossible", error);
      }
    },
  );
}
