/**
 * The home scene of an ambiance, as ready-to-insert SVG markup.
 *
 * Each scene is drawn twice: whole for a wide screen, where it fills the hero
 * behind the text and keeps its right side (preserveAspectRatio xMax), and
 * framed on its figures for a narrower screen, where it comes under the text:
 * it scrolls sideways on a phone, and on a wider strip the rest of the canvas
 * shows on its left ("meet"), rather than its top being cut. The garden is drawn once more for each mode, because its sky and its
 * colours follow the palette and the light; the forest scenes have one look.
 * Gradient ids are prefixed per copy: two copies on the page must not share
 * one, or the hidden copy's gradients would vanish with it.
 */
import type { AmbianceId } from "@/lib/ambiance";
import { describeScene, type SceneModel } from "@/lib/scenes/pipeline";
import { drawGarden } from "@/lib/scenes/jardin";
import { drawButterflies, drawLog, drawRing, type SceneDetails } from "@/lib/scenes/foret";
import { drawMountain } from "@/lib/scenes/montagne";
import { escapeXml } from "@/lib/scenes/svg-kit";
import type { SceneDrawing } from "@/lib/scenes/types";

export type SceneVariant = { key: string; wide: string; narrow: string; narrowWidth: number; mode: "light" | "dark" | "any" };

/** Which side of a wide scene stays in view when the hero crops it: the
 * figures on the right, or the middle for the ring. */
type Anchor = "xMax" | "xMid";

const FIGURES: Record<AmbianceId, string> = {
  jardin: "Une jardinière, une plante par candidature",
  souche: "Un tronc moussu, un champignon par candidature",
  papillons: "Une branche au matin, de l'œuf au papillon, une figure par candidature",
  cercle: "Un cercle de fées, un champignon lumineux par candidature",
  sommet: "Une montagne à l'aube, une étape de l'ascension par candidature",
};

/** A forest scene holds links (its figures): it is a group, not a picture. */
function wrap(drawing: SceneDrawing, alt: string, view: "wide" | "narrow", anchor: Anchor, role: "img" | "group"): string {
  const box = view === "wide" ? `0 0 ${drawing.width} ${drawing.height}` : `${drawing.crop.x} ${drawing.crop.y} ${drawing.crop.width} ${drawing.crop.height}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="${view === "wide" ? `${anchor}YMax slice` : "xMaxYMax meet"}" role="${role}" aria-label="${escapeXml(alt)}" ` +
    `font-family="var(--font-geist-sans), system-ui, sans-serif" class="scene-svg">${drawing.body}</svg>`
  );
}

function variant(
  key: string,
  mode: SceneVariant["mode"],
  draw: (prefix: string) => SceneDrawing,
  alt: string,
  narrowHeight: number,
  { anchor = "xMax", role = "img" }: { anchor?: Anchor; role?: "img" | "group" } = {},
): SceneVariant {
  const wide = draw(`${key}-w`);
  const narrow = draw(`${key}-n`);
  return {
    key,
    mode,
    wide: wrap(wide, alt, "wide", anchor, role),
    narrow: wrap(narrow, alt, "narrow", anchor, role),
    narrowWidth: Math.round((narrow.crop.width / narrow.crop.height) * narrowHeight),
  };
}

/** Palette hues, as globals.css sets --hue for each. */
const PALETTE_HUES: Record<string, number> = {
  rose: 350,
  violet: 295,
  indigo: 265,
  océan: 235,
  sauge: 165,
  forêt: 145,
  ambre: 60,
  corail: 30,
};

export function renderHomeScene(
  ambiance: AmbianceId,
  model: SceneModel,
  { palette, details = {}, narrowHeight = 300 }: { palette: string; details?: SceneDetails; narrowHeight?: number },
): SceneVariant[] {
  const alt = describeScene(model, FIGURES[ambiance]);
  switch (ambiance) {
    case "jardin": {
      const hue = PALETTE_HUES[palette] ?? PALETTE_HUES.rose;
      return [
        variant("jl", "light", (prefix) => drawGarden(model, { hue, night: false, prefix }), alt, narrowHeight),
        variant("jd", "dark", (prefix) => drawGarden(model, { hue, night: true, prefix }), alt, narrowHeight),
      ];
    }
    case "souche":
      return [variant("fs", "any", (prefix) => drawLog(model, prefix, details), alt, narrowHeight, { role: "group" })];
    case "papillons":
      return [variant("fp", "any", (prefix) => drawButterflies(model, prefix, details), alt, narrowHeight, { role: "group" })];
    case "cercle":
      return [variant("fc", "any", (prefix) => drawRing(model, prefix, details), alt, narrowHeight, { anchor: "xMid", role: "group" })];
    case "sommet":
      return [variant("ms", "any", (prefix) => drawMountain(model, prefix, details), alt, narrowHeight, { role: "group" })];
  }
}

export type { SceneDetails } from "@/lib/scenes/foret";
