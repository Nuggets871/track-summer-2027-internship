import type { AppProfile } from "@/lib/data/profile";
import type { AppSettings } from "@/lib/data/settings";
import { EDUCATION_LEVELS, LANGUAGE_LEVELS, labelFor } from "@/lib/constants";
import { availabilityLine } from "@/lib/ai/profile-context";

/**
 * What an assistant reads when it connects: whose search it works on, and
 * how to use the tools for that person.
 *
 * It says who the person is in a few lines (first name, studies, the
 * internship sought, languages, availability), enough for the assistant to
 * search offers that fit without asking. It never carries a contact detail:
 * the email, the phone and the address stay behind getCandidateProfile, which
 * the assistant calls when a form needs them.
 */
export function mcpInstructions(
  profile: AppProfile,
  settings: Pick<AppSettings, "preferredCountries" | "preferredSectors">,
  fullAccess = false,
): string {
  const name = profile.firstName?.trim() || null;
  const who = name ?? "la personne connectée";
  const highest = profile.educationHistory.find((entry) => entry.highest) ?? profile.educationHistory[0] ?? null;
  const studies = [
    profile.fieldOfStudy,
    profile.educationLevel ? labelFor(EDUCATION_LEVELS, profile.educationLevel) : null,
    highest?.institution,
    profile.graduationYear ? `diplôme prévu en ${profile.graduationYear}` : null,
  ].filter(Boolean);
  const languages = profile.languages.map((language) => `${language.language} (${labelFor(LANGUAGE_LEVELS, language.level).toLowerCase()})`);

  const facts = [
    profile.headline ? `Sa présentation : ${profile.headline.trim().replace(/([^.!?])$/, "$1.")}` : null,
    studies.length ? `Études : ${studies.join(", ")}.` : null,
    profile.skills.length ? `Compétences principales : ${profile.skills.slice(0, 15).join(", ")}.` : null,
    languages.length ? `Langues : ${languages.join(", ")}.` : null,
    profile.availabilityStart || profile.minDurationWeeks || profile.maxDurationWeeks ? availabilityLine(profile) : null,
    settings.preferredCountries.length ? `Pays visés : ${settings.preferredCountries.join(", ")}.` : null,
    settings.preferredSectors.length ? `Secteurs visés : ${settings.preferredSectors.join(", ")}.` : null,
    profile.workAuthorization ? `Droit au travail : ${profile.workAuthorization}.` : null,
  ].filter(Boolean);

  return [
    `Stage Copilot est l'espace de recherche de stage de ${who}. Chaque outil agit sur son compte, et sur aucun autre.`,
    facts.length ? `\n${facts.join("\n")}` : `\nSon profil est encore vide : propose-lui de le remplir dans Stage Copilot avant de chercher des offres en son nom.`,
    "",
    "Pour travailler avec ces outils :",
    `- Quand ${who} demande quoi faire, commence par getTodayAgenda : dates limites, actions dues, relances et candidatures prêtes à envoyer.`,
    `- Cherche des offres qui correspondent à ce profil et dépose-les avec addInternships (offres publiées) ou addSpontaneousTargets (entreprises à contacter). Elles arrivent dans les Pistes de son Agent IA, où ${who} les trie.`,
    "- Avant d'ajouter, appelle listInternships pour ne pas proposer ce qui est déjà suivi.",
    "- Pour postuler, getApplicationPack donne l'offre, l'analyse et les réponses prêtes pour un formulaire ; generateCv et generateCoverLetter préparent les documents. S'il a fourni ses modèles (getDocumentModels), adaptCvToTemplate garde la mise en page de son CV Word et generateSpontaneousMessage écrit comme son mail de candidature spontanée.",
    `- Chaque modification que tu fais est visible par ${who} dans Agent IA > Historique, qui peut l'annuler.`,
    "- Une coordonnée (email, téléphone, adresse) ne sert qu'à remplir une candidature : demande-la avec getCandidateProfile au moment d'en avoir besoin.",
    ...(fullAccess
      ? [
          "",
          `${who} a donné l'accès complet à cette connexion : tu peux aussi gérer son profil (updateCandidateProfile, setReferenceCoverLetter, setSpontaneousMessageReference, updateSearchPreferences), ses candidatures (updateApplication, deleteApplication, restoreApplication), ses documents (listDocuments, uploadDocument, deleteDocument) et la compatibilité (saveCompatibility, recalculateCompatibility).`,
          "- Écris toi-même le CV et la lettre avec ta propre IA : getDraftingContext donne la matière, saveCv et saveCoverLetter les enregistrent. generateCv et generateCoverLetter restent là pour passer par l'IA de l'application.",
          "- Estime toi-même la compatibilité d'une offre avec le profil et enregistre-la avec saveCompatibility.",
          `- Avant de modifier le profil ou de supprimer quoi que ce soit, dis à ${who} ce que tu vas changer et attends son accord. N'invente jamais une expérience, un diplôme ou une compétence.`,
        ]
      : []),
    "- Écris en français et tutoie, comme le fait l'application.",
  ].join("\n");
}
