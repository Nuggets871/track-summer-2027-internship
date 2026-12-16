/**
 * The colour you dress the app in, and whether the room is lit or not.
 *
 * Two independent settings, the way a game lets you pick a character before
 * turning the lights down:
 *
 * - the palette (`data-theme` on <html>): 8 hues, each one carried by the
 *   rose-and-neutral set of tokens in globals.css. "rose" is the app's own
 *   colour, the one it launched with; the others are borrowed moods;
 * - the mode (`data-mode` on <html>): light or dark, or system, which follows
 *   the operating system.
 *
 * The CSS keys off those attributes, so a new palette is a block in
 * globals.css plus one entry here, and nothing changes in the components.
 */

export type ThemeMode = "light" | "dark" | "system";

export type ThemePalette = {
  id: string;
  label: string;
  /** What the colour says about the app, in one word of French. */
  mood: string;
  /** The primary of each mode, exactly as globals.css sets it: used for the
   * swatch, so the chooser never drifts from what the screen renders. */
  swatch: { light: string; dark: string };
};

export const DEFAULT_PALETTE = "rose";
export const DEFAULT_MODE: ThemeMode = "system";

export const THEME_PALETTES: ThemePalette[] = [
  { id: "rose", label: "Rose", mood: "La couleur d'origine", swatch: { light: "oklch(0.63 0.21 350)", dark: "oklch(0.72 0.18 350)" } },
  { id: "violet", label: "Violet", mood: "Calme et concentré", swatch: { light: "oklch(0.58 0.22 295)", dark: "oklch(0.71 0.19 295)" } },
  { id: "indigo", label: "Indigo", mood: "Sérieux, studieux", swatch: { light: "oklch(0.55 0.18 265)", dark: "oklch(0.7 0.16 265)" } },
  { id: "océan", label: "Océan", mood: "Clair, méthodique", swatch: { light: "oklch(0.58 0.15 235)", dark: "oklch(0.71 0.13 235)" } },
  { id: "sauge", label: "Sauge", mood: "Posé, naturel", swatch: { light: "oklch(0.56 0.13 165)", dark: "oklch(0.7 0.12 165)" } },
  { id: "forêt", label: "Forêt", mood: "L'avancée tranquille", swatch: { light: "oklch(0.54 0.16 145)", dark: "oklch(0.69 0.15 145)" } },
  { id: "ambre", label: "Ambre", mood: "Chaleureux, énergique", swatch: { light: "oklch(0.6 0.14 60)", dark: "oklch(0.75 0.14 65)" } },
  { id: "corail", label: "Corail", mood: "Franc, direct", swatch: { light: "oklch(0.62 0.19 30)", dark: "oklch(0.72 0.16 30)" } },
];

export const THEME_MODES: { id: ThemeMode; label: string }[] = [
  { id: "light", label: "Clair" },
  { id: "dark", label: "Sombre" },
  { id: "system", label: "Système" },
];

/** The palette a stored value stands for, falling back on the app's own. */
export function resolvePalette(id: string | null | undefined): string {
  return THEME_PALETTES.some((p) => p.id === id) ? (id as string) : DEFAULT_PALETTE;
}

/** next-themes keeps the mode in a `theme` class on <html>; a value it cannot
 * match (an old build's "system", a hand-edited one) resolves to the default. */
export function resolveMode(theme: string | undefined): ThemeMode {
  return theme === "light" || theme === "dark" || theme === "system" ? theme : DEFAULT_MODE;
}
