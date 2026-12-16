/**
 * The ambiance: the whole look of the app around the content.
 *
 * The garden is the default: it wears the palette and the mode the person
 * picked (see src/lib/theme.ts). Every other ambiance carries its own
 * colours and its own mode, and a living scene on the home page: the three
 * forests add mossy trunks on the sides of the page, the mountain climbs to
 * a summit at dawn. While one of them is on, the palette and the mode wait
 * in the account, unused.
 *
 * The CSS keys off `data-ambiance` on <html>, written by the layouts.
 */

export type AmbianceId = "jardin" | "souche" | "papillons" | "cercle" | "sommet";

export type Ambiance = {
  id: AmbianceId;
  label: string;
  /** One line of French: what the home scene shows. */
  mood: string;
  /** The mode the ambiance imposes, or null when it follows the account's. */
  forcedMode: "light" | "dark" | null;
  /** Mossy trunks on the sides of the page. */
  forest: boolean;
  /** A home scene whose figures are links, with tooltips and a pointer
   * that ties each figure to its row (every scene but the garden). */
  liveScene: boolean;
  /** The little picture of the chooser. */
  motif: "planter" | "forest" | "mountain";
  /** Three colours for the chooser's swatch: ground, scene, action. */
  swatch: [string, string, string];
};

export const DEFAULT_AMBIANCE: AmbianceId = "jardin";

export const AMBIANCES: Ambiance[] = [
  {
    id: "jardin",
    label: "Jardinière",
    mood: "Une plante par candidature, aux couleurs de ta palette",
    forcedMode: null,
    forest: false,
    liveScene: false,
    motif: "planter",
    swatch: ["#feeaf2", "#ffb4b5", "#b10074"],
  },
  {
    id: "souche",
    label: "Souche au crépuscule",
    mood: "Des champignons poussent sur un tronc couché",
    forcedMode: "light",
    forest: true,
    liveScene: true,
    motif: "forest",
    swatch: ["#f8eff2", "#e4b3c8", "#2f5d46"],
  },
  {
    id: "papillons",
    label: "Métamorphose du matin",
    mood: "De la chrysalide au papillon posé sur sa fleur",
    forcedMode: "light",
    forest: true,
    liveScene: true,
    motif: "forest",
    swatch: ["#eff4ea", "#f4b9cf", "#a8396a"],
  },
  {
    id: "cercle",
    label: "Cercle de fées",
    mood: "Des champignons lumineux en cercle, sous la lune",
    forcedMode: "dark",
    forest: true,
    liveScene: true,
    motif: "forest",
    swatch: ["#0f211c", "#2a4a3e", "#f2a9c8"],
  },
  {
    id: "sommet",
    label: "Cordée à l'aube",
    mood: "Du camp de base au drapeau, la montagne rosit au lever du jour",
    forcedMode: "light",
    forest: false,
    liveScene: true,
    motif: "mountain",
    swatch: ["#e3ecf3", "#d9a596", "#d85f2a"],
  },
];

/** The ambiances with mossy trunks on the sides of the page. */
export type ForestAmbiance = Extract<AmbianceId, "souche" | "papillons" | "cercle">;

export function isForestAmbiance(id: AmbianceId): id is ForestAmbiance {
  return AMBIANCES.some((ambiance) => ambiance.id === id && ambiance.forest);
}

export function isAmbianceId(value: unknown): value is AmbianceId {
  return AMBIANCES.some((ambiance) => ambiance.id === value);
}

/** The ambiance a stored value stands for, falling back on the garden. */
export function resolveAmbiance(value: string | null | undefined): AmbianceId {
  return isAmbianceId(value) ? value : DEFAULT_AMBIANCE;
}

export function getAmbiance(id: AmbianceId): Ambiance {
  return AMBIANCES.find((ambiance) => ambiance.id === id) ?? AMBIANCES[0];
}
