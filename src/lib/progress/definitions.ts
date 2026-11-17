/**
 * The progress system.
 *
 * Gamification here is meant to be useful, not noisy: points come from actions
 * that actually move a job search forward, and a streak only asks for one of
 * them a day. There are no hearts, no lives and no ranking between users.
 *
 * All of this is defined server side and awarded server side (see
 * src/lib/progress/award.ts). The client only displays what it is given.
 */

export type ProgressAction =
  | "OFFER_ADDED"
  | "APPLIED"
  | "FOLLOW_UP"
  | "DOCUMENT_GENERATED"
  | "INTERVIEW"
  | "OFFER_RECEIVED"
  | "PROFILE_COMPLETED";

/** Points per action. Kept in one table so the numbers stay honest. */
export const XP_VALUES: Record<ProgressAction, number> = {
  OFFER_ADDED: 5,
  APPLIED: 20,
  FOLLOW_UP: 10,
  DOCUMENT_GENERATED: 15,
  INTERVIEW: 30,
  OFFER_RECEIVED: 50,
  PROFILE_COMPLETED: 25,
};

export const XP_LABELS: Record<ProgressAction, string> = {
  OFFER_ADDED: "Offre ajoutée",
  APPLIED: "Candidature envoyée",
  FOLLOW_UP: "Relance faite",
  DOCUMENT_GENERATED: "Document généré",
  INTERVIEW: "Entretien décroché",
  OFFER_RECEIVED: "Offre reçue",
  PROFILE_COMPLETED: "Profil complété",
};

/**
 * Levels by total XP. Thresholds grow so the first levels come quickly (the
 * first week feels rewarding) and later ones take a real search.
 */
export const LEVELS = [
  { level: 1, name: "Premiers pas", minXp: 0 },
  { level: 2, name: "En piste", minXp: 50 },
  { level: 3, name: "En mouvement", minXp: 150 },
  { level: 4, name: "Régulier", minXp: 350 },
  { level: 5, name: "Persévérant", minXp: 700 },
  { level: 6, name: "Stratège", minXp: 1200 },
  { level: 7, name: "Fin négociateur", minXp: 2000 },
  { level: 8, name: "Recherche maîtrisée", minXp: 3200 },
] as const;

export type Level = (typeof LEVELS)[number];

export type LevelProgress = {
  level: Level;
  next: Level | null;
  /** XP earned inside the current level. */
  intoLevel: number;
  /** XP the current level spans, or null at the top. */
  levelSpan: number | null;
  /** 0 to 1, for the progress bar. */
  ratio: number;
};

export function levelFor(xp: number): LevelProgress {
  let index = 0;
  for (let i = 0; i < LEVELS.length; i += 1) {
    if (xp >= LEVELS[i].minXp) index = i;
  }
  const level = LEVELS[index];
  const next = LEVELS[index + 1] ?? null;
  const intoLevel = xp - level.minXp;
  const levelSpan = next ? next.minXp - level.minXp : null;
  return {
    level,
    next,
    intoLevel,
    levelSpan,
    ratio: levelSpan ? Math.min(1, intoLevel / levelSpan) : 1,
  };
}

/** Badges are milestones, each earned once. */
export type BadgeDefinition = {
  key: string;
  name: string;
  description: string;
  /** How the badge is checked, evaluated after every award. */
  check: (stats: BadgeStats) => boolean;
};

export type BadgeStats = {
  applicationsCreated: number;
  applicationsSent: number;
  documentsGenerated: number;
  interviews: number;
  offers: number;
  longestStreak: number;
  totalXp: number;
};

export const BADGES: BadgeDefinition[] = [
  { key: "first-offer", name: "Première piste", description: "Ajouter une première offre.", check: (s) => s.applicationsCreated >= 1 },
  { key: "first-application", name: "Premier envoi", description: "Envoyer une première candidature.", check: (s) => s.applicationsSent >= 1 },
  { key: "five-applications", name: "Cinq sur le feu", description: "Envoyer cinq candidatures.", check: (s) => s.applicationsSent >= 5 },
  { key: "twenty-applications", name: "Machine à candidater", description: "Envoyer vingt candidatures.", check: (s) => s.applicationsSent >= 20 },
  { key: "first-document", name: "Plume affûtée", description: "Générer un CV ou une lettre.", check: (s) => s.documentsGenerated >= 1 },
  { key: "first-interview", name: "Porte ouverte", description: "Décrocher un premier entretien.", check: (s) => s.interviews >= 1 },
  { key: "first-offer-received", name: "Proposition", description: "Recevoir une offre.", check: (s) => s.offers >= 1 },
  { key: "streak-3", name: "Trois jours", description: "Trois jours d'affilée.", check: (s) => s.longestStreak >= 3 },
  { key: "streak-7", name: "Une semaine", description: "Sept jours d'affilée.", check: (s) => s.longestStreak >= 7 },
  { key: "streak-30", name: "Un mois", description: "Trente jours d'affilée.", check: (s) => s.longestStreak >= 30 },
  { key: "level-5", name: "Persévérant", description: "Atteindre le niveau 5.", check: (s) => s.totalXp >= 700 },
];

export function badgeByKey(key: string): BadgeDefinition | undefined {
  return BADGES.find((badge) => badge.key === key);
}
