/**
 * The skills a CV shows without naming them: a mission that writes a
 * retro-planning and a RACI is project management, one that analyses waste
 * and looks for corrective actions is continuous improvement.
 *
 * Each skill needs a precise clue, never a word that also means something
 * else ("vente" is in "point de vente", "inventory" in a game's inventory):
 * a skill read here lands in the profile and in the matching with offers,
 * where a wrong one costs more than a missing one. Personal qualities
 * ("curieuse", "rigoureuse") are not deduced.
 *
 * The clues are matched on text folded to lower case without accents.
 */
const DEDUCTIONS: { skill: string; clue: RegExp }[] = [
  { skill: "Gestion de projet", clue: /\b(?:gestion de projets?|chef(?:fe)? de projet|pilotage de projets?|retro-?planning|diagramme de gantt|gantt|raci|project management|project manager)\b/ },
  { skill: "Agile", clue: /\b(?:sprints?|sprint planning|daily (?:stand-?ups?|meetings?)|scrum|kanban|methodes? agiles?|agile)\b/ },
  { skill: "Amélioration continue", clue: /\b(?:amelioration continue|continuous improvement|lean manufacturing|kaizen|reduction des gaspillages|gaspillages? de matieres?|actions? correctives?)\b/ },
  { skill: "Contrôle qualité", clue: /\b(?:controles? qualite|support qualite|fiches? de (?:suivi de )?controle|points? de controle|responsable qualite|quality control|quality assurance|stage en qualite)\b/ },
  { skill: "Relation client", clue: /\b(?:relation client|accueil (?:des |du )?clients?|service (?:a la )?client(?:ele)?|customer service|client relations?|conseiller les clients|conseil client)\b/ },
  { skill: "Gestion de caisse", clue: /\b(?:encaissement|gestion de caisse|cloture de caisse|hote(?:sse)? de caisse|cashier)\b/ },
  { skill: "Gestion des stocks", clue: /\b(?:gestion des stocks?|suivi des stocks?|stock management|inventory management)\b/ },
  { skill: "Planification de production", clue: /\b(?:planification de (?:la )?production|production planning|ordonnancement)\b/ },
  { skill: "Éco-conception", clue: /\beco-?conception|ecodesign\b/ },
  { skill: "CAO", clue: /\b(?:cao|conception assistee par ordinateur|computer-aided design|modelisation 3d|3d modell?ing)\b/ },
  { skill: "Tests automatisés", clue: /\b(?:tests? automatises?|automated tests?|regression tests?|tests? de non-regression|tests? unitaires|unit tests?|tests? end-to-end|end-to-end tests?|tests? e2e)\b/ },
  { skill: "Clean Code", clue: /\bclean code\b/ },
  { skill: "Refactoring", clue: /\b(?:refactor(?:ing|ed|s|ise|isation|isé)?|refonte du code|legacy code)\b/ },
  { skill: "Architecture événementielle", clue: /\b(?:event-driven|architecture evenementielle|traitement asynchrone|asynchronous (?:event )?processing|asynchronous tasks?)\b/ },
  { skill: "Webhooks", clue: /\bwebhooks?\b/ },
  { skill: "Temps réel", clue: /\b(?:real-time|temps reel)\b/ },
  { skill: "Responsive design", clue: /\b(?:responsive|mobile-first)\b/ },
  { skill: "Internationalisation", clue: /\b(?:multilingual interface|interface multilingue|internationali[sz]ation|i18n)\b/ },
  { skill: "Web scraping", clue: /\b(?:scrap(?:e|es|ed|ing|er|ping)|web scraping)\b/ },
  { skill: "OCR", clue: /\b(?:ocr|optical character recognition|reconnaissance optique)\b/ },
  { skill: "CI/CD", clue: /\b(?:ci\/cd|integration continue|deploiement continu|continuous (?:integration|deployment)|github actions|gitlab ci)\b/ },
  { skill: "Tableaux de bord", clue: /\b(?:dashboards?|tableaux? de bord)\b/ },
  { skill: "Data visualisation", clue: /\b(?:data ?visuali[sz]ation|dataviz|visuali[sz]er (?:les |leurs |des )?donnees|visuali[sz]e (?:their |the )?(?:data|usage))\b/ },
  { skill: "Analyse de données", clue: /\b(?:analyse (?:de |des )?donnees|data analysis|analyse statistique|statistical analysis)\b/ },
  { skill: "Reporting", clue: /\breporting\b/ },
  { skill: "Modélisation financière", clue: /\b(?:modele de valorisation|valuation model|modelisation financiere|financial modell?ing)\b/ },
  { skill: "Comptabilité", clue: /\b(?:tenir la comptabilite|tenue de (?:la )?comptabilite|bookkeeping)\b/ },
  { skill: "Gestion budgétaire", clue: /\b(?:gestion (?:d'un |du )?budget|budget management|suivi budgetaire|managed a budget)\b/ },
  { skill: "Négociation", clue: /\b(?:negociation|negocier|negotiat(?:e|ed|ion))\b/ },
  { skill: "Prospection commerciale", clue: /\b(?:prospection|prospecting|developpement commercial|business development)\b/ },
  { skill: "Recrutement", clue: /\b(?:recrutement|recruiting|recruitment)\b/ },
  { skill: "Management d'équipe", clue: /\b(?:encadrement d'(?:une )?equipe|management d'equipe|coordination d'une equipe|team lead|led a team|managed a team|manage(?:d)? \d+ (?:people|persons))\b/ },
  { skill: "Communication", clue: /\b(?:supports? de communication|plan de communication|community management|reseaux sociaux|social media)\b/ },
  { skill: "Documentation technique", clue: /\b(?:documentation technique|redaction (?:de (?:la )?)?documentation|technical documentation)\b/ },
  { skill: "Veille", clue: /\bveille (?:technologique|concurrentielle|marche|reglementaire)\b/ },
  { skill: "Recherche utilisateur", clue: /\b(?:tests? utilisateurs?|user (?:research|testing|interviews?)|entretiens utilisateurs?)\b/ },
  { skill: "Maquettage", clue: /\b(?:wireframes?|maquettes?|mock-?ups?|prototypage)\b/ },
  { skill: "Cybersécurité", clue: /\b(?:cybersecurite|securite informatique|cybersecurity|pentest|tests? d'intrusion|penetration testing)\b/ },
];

const fold = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’`]/g, "'");

/** The skills the text shows, in the order of the table above. */
export function deducedSkills(text: string): string[] {
  const folded = fold(text);
  return DEDUCTIONS.filter(({ clue }) => clue.test(folded)).map(({ skill }) => skill);
}
