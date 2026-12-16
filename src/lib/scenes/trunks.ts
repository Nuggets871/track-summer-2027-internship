/**
 * The two mossy trunks standing on the sides of the page in a forest
 * ambiance, each drawn in two layers:
 *
 * - `still`: the bark, the moss cushions and the bracket fungi, a whole SVG
 *   file served from public/ambiance (written by scripts/draw-trunks.ts) and
 *   cached by the browser;
 * - `live`: what moves or answers a click (ferns, families of mushrooms, the
 *   creatures), inlined in the page by ForestTrunks so the pointer reaches it.
 *
 * Both come from one pass with one seeded random, so they always fit each
 * other. The picture is 230 wide and 2400 tall, anchored at its roots: the
 * features sit in the bottom 900, the bark goes on above for tall windows.
 */
import type { ForestAmbiance as ForestAmbianceId } from "@/lib/ambiance";
import { createRandom, fern, fmt, type Random } from "@/lib/scenes/svg-kit";
import {
  BRACKET,
  CUSHION,
  bracketGroup,
  bracketTop,
  cushion,
  mushroomFamily,
  pivot,
  toadstoolDefs,
  waveLine,
  type BracketColors,
  type CushionColors,
  type Point,
  type Shelf,
  type ToadstoolColors,
} from "@/lib/scenes/moss-kit";
import { ant, beetle, glowworm, ladybug, owlHollow, spiderWeb } from "@/lib/scenes/creatures";
import { DUSK_CUSHION, DUSK_TOADSTOOL, MORNING_TOADSTOOL, NIGHT_CUSHION, ringToadstool } from "@/lib/scenes/foret";

export type TrunkSide = "left" | "right";
type ForestAmbiance = ForestAmbianceId;

export const TRUNK_WIDTH = 230;
export const TRUNK_HEIGHT = 2400;
/** The height of the part with moss, fungi and creatures, at the bottom. */
const FEATURES = 900;

type TrunkPlace = {
  side: TrunkSide;
  direction: number;
  edgeAt: (y: number) => number;
  across: (fraction: number, y: number) => number;
  pads: [number, number][];
  shelves: Shelf[];
  random: Random;
};

type TrunkTheme = {
  bark: string;
  barkLight: string;
  barkDark: string;
  fern: string;
  cushion: CushionColors;
  toadstool: ToadstoolColors;
  bracket: BracketColors;
  spore: string;
  bracketRows: Record<TrunkSide, [number, number]>;
  creatures: (place: TrunkPlace) => string;
};

/** Two ants walking out along the top of a bracket, their feet on it. */
function antsOnShelf({ side, direction, shelves }: TrunkPlace): string {
  const shelf = shelves[side === "left" ? 1 : 0];
  return [
    [0.22, 6.5],
    [0.5, 6],
  ]
    .map(([progress, size], index) => {
      const [footX, footY] = bracketTop(shelf.x, shelf.y, shelf.width, direction, progress);
      return ant(footX, footY + 0.6, size, { facing: direction, reach: 5, pace: 7, delay: -index * 1.9 });
    })
    .join("");
}

const THEMES: Record<ForestAmbiance, TrunkTheme> = {
  souche: {
    bark: "#6f5f56",
    barkLight: "#a08d80",
    barkDark: "#463830",
    fern: "#5f8f55",
    cushion: DUSK_CUSHION,
    toadstool: DUSK_TOADSTOOL,
    bracket: BRACKET,
    spore: "#fff6e0",
    bracketRows: { left: [380, 640], right: [300, 560] },
    creatures: (place) => {
      const { side, edgeAt, across, pads } = place;
      const parts = [antsOnShelf(place)];
      if (side === "left") {
        parts.push(spiderWeb(across(0.5, 500), 500, 22), ladybug(edgeAt(pads[0][0] + 40) - 12, pads[0][0] + 40, 9, 160, [1, 1]));
      } else {
        parts.push(beetle(across(0.55, 470), 470, 11, 12));
      }
      return parts.join("");
    },
  },
  papillons: {
    bark: "#7d6b5f",
    barkLight: "#a8968a",
    barkDark: "#4a3c34",
    fern: "#5d8f4c",
    cushion: CUSHION,
    toadstool: MORNING_TOADSTOOL,
    bracket: BRACKET,
    spore: "#fff6e0",
    bracketRows: { left: [380, 640], right: [300, 560] },
    creatures: (place) => {
      const { side, edgeAt, across, pads } = place;
      const parts = [antsOnShelf(place)];
      if (side === "left") {
        parts.push(ladybug(edgeAt(pads[0][0] + 40) - 12, pads[0][0] + 40, 9, 160, [1, 1]));
      } else {
        parts.push(beetle(across(0.55, 470), 470, 11, 12), ladybug(edgeAt(pads[2][0] + 50) + 14, pads[2][0] + 50, 9, -20, [-1, 1]));
      }
      return parts.join("");
    },
  },
  cercle: {
    bark: "#3a322c",
    barkLight: "#5a4d43",
    barkDark: "#1d1916",
    fern: "#3f6e4f",
    cushion: NIGHT_CUSHION,
    toadstool: ringToadstool("APPLIED"),
    bracket: { band0: "#cdbcae", band1: "#a8978a", band2: "#8a7a6e", band3: "#ddd0c4", rim: "#efe5da", shadow: "#000000" },
    spore: "#ffe9f2",
    bracketRows: { left: [380, 640], right: [300, 600] },
    creatures: ({ side, edgeAt, across, pads, direction, random }) => {
      const parts = [side === "left" ? owlHollow(across(0.42, 492), 492, 17) : spiderWeb(across(0.48, 486), 486, 24, { color: "#e6eef0", spiderColor: "#151210" })];
      pads.forEach(([top, bottom], padIndex) => {
        for (let worm = 0; worm < 3; worm++) {
          const y = top + (bottom - top) * (0.3 + 0.2 * worm);
          parts.push(glowworm(edgeAt(y) - direction * random.uniform(8, 20), y, -(padIndex * 3 + worm) * 0.7));
        }
      });
      return parts.join("");
    },
  },
};

const SEEDS: Record<TrunkSide, number> = { left: 3, right: 8 };

export type TrunkDrawing = { still: string; live: string };

/** The view box both layers share: the features in the bottom 900. */
export const TRUNK_VIEW_BOX = `0 ${FEATURES - TRUNK_HEIGHT} ${TRUNK_WIDTH} ${TRUNK_HEIGHT}`;

export function drawTrunk(ambiance: ForestAmbiance, side: TrunkSide): TrunkDrawing {
  const theme = THEMES[ambiance];
  const seed = SEEDS[side];
  const random = createRandom(seed + (side === "left" ? 0 : 50));
  const prefix = `trunk-${side}`;
  const direction = side === "left" ? 1 : -1;
  const outer = side === "left" ? 0 : TRUNK_WIDTH;
  const innerEdge = outer + direction * 122;
  const height = FEATURES;
  const top = FEATURES - TRUNK_HEIGHT;
  const flareStart = height - 220;
  const edgeAt = (y: number) => innerEdge + direction * (Math.sin(y / 120 + seed) * 5 + Math.max(0, (y - flareStart) / 220) ** 2.2 * 24);
  const across = (fraction: number, y: number) => outer + (edgeAt(y) - outer) * fraction;

  const ys: number[] = [];
  for (let y = top; y <= height; y += 15) ys.push(y);
  const still = [
    `<path d="M${outer} ${top - 2} ${ys.map((y) => `L${fmt(edgeAt(y))} ${y}`).join(" ")} L${outer} ${height + 2}Z" fill="${theme.bark}"/>`,
    `<path d="M${outer} ${top - 2} ${ys.map((y) => `L${fmt(across(0.42, y))} ${y}`).join(" ")} L${outer} ${height + 2}Z" fill="${theme.barkDark}" opacity=".35"/>`,
    `<path d="M${fmt(across(0.66, top))} ${top} ${ys.map((y) => `L${fmt(across(0.66, y))} ${y}`).join(" ")} ${[...ys]
      .reverse()
      .map((y) => `L${fmt(across(0.8, y))} ${y}`)
      .join(" ")}Z" fill="${theme.barkLight}" opacity=".45"/>`,
  ];
  // long, soft bark lines with gaps, like a pen stroke
  [0.18, 0.34, 0.52, 0.72, 0.88].forEach((fraction, column) => {
    let y = top + random.uniform(-40, 40);
    while (y < height - 40) {
      const length = random.uniform(90, 200);
      const line = Array.from({ length: 7 }, (_, step) => {
        const pointY = y + (length * step) / 6;
        return `${fmt(across(fraction, pointY) + Math.sin(pointY / 40 + column) * 2.5)} ${fmt(pointY)}`;
      });
      still.push(`<path d="M${line.join(" L")}" stroke="${theme.barkDark}" stroke-width="2.2" stroke-linecap="round" fill="none" opacity=".45"/>`);
      y += length + random.uniform(30, 70);
    }
  });
  for (let knot = 0; knot < 2; knot++) {
    const knotY = random.uniform(180, height - 420);
    const knotX = across(random.uniform(0.35, 0.6), knotY);
    still.push(
      `<ellipse cx="${fmt(knotX)}" cy="${fmt(knotY)}" rx="8" ry="13" fill="${theme.barkDark}" opacity=".55"/><ellipse cx="${fmt(knotX + 1)}" cy="${fmt(knotY + 1)}" rx="4" ry="8" fill="${theme.bark}"/>`,
    );
  }
  for (let root = 0; root < 2; root++) {
    const startY = height - 70 - root * 40;
    const rootX = edgeAt(startY);
    const endX = rootX + direction * (12 + root * 6);
    still.push(
      `<path d="M${fmt(rootX - direction * 14)} ${fmt(startY - 16)} Q${fmt(rootX + direction * 22)} ${fmt(startY)} ${fmt(endX)} ${height + 2} ` +
        `L${fmt(endX - direction * 24)} ${height + 2} Q${fmt(rootX)} ${fmt(startY + 20)} ${fmt(rootX - direction * 14)} ${fmt(startY + 6)}Z" fill="${theme.bark}"/>`,
    );
  }
  // moss: cushions hugging the inner edge, thick at the foot
  const coat = (start: number, end: number, depth: number, spill = 4) => {
    const lens = (y: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, (y - start) / (end - start)))) ** 0.7;
    const coatYs: number[] = [];
    for (let y = Math.floor(start); y <= end; y += 4) coatYs.push(y);
    const attached: Point[] = coatYs.map((y) => [edgeAt(y) + direction * spill * lens(y), y]);
    const free = waveLine(
      random,
      coatYs.map((y) => [edgeAt(y) - direction * (depth * lens(y) + 1), y] as Point),
      7 * direction,
      60,
    );
    return cushion(random, attached, free, direction, { colors: theme.cushion });
  };
  const pads: [number, number][] = [];
  for (const start of [random.uniform(50, 80), random.uniform(200, 230), random.uniform(340, 370)]) {
    const length = random.uniform(70, 110);
    still.push(coat(start, start + length, random.uniform(26, 34)));
    pads.push([start, start + length]);
  }
  still.push(coat(height * 0.6, height + 40, 48, 5));
  const shelves: Shelf[] = [];
  for (const groupY of theme.bracketRows[side]) {
    const group = bracketGroup(random, edgeAt(groupY) - direction * 4, groupY, direction, theme.bracket);
    still.push(group.markup);
    shelves.push(group.top);
  }

  const familyColors = { toadstool: theme.toadstool, cushion: theme.cushion, spore: theme.spore };
  const live = [`<defs>${toadstoolDefs(prefix, theme.toadstool)}</defs>`];
  live.push(theme.creatures({ side, direction, edgeAt, across, pads, shelves, random }));
  const padY = pads[1][0] + 30;
  live.push(mushroomFamily(random, prefix, edgeAt(padY) - direction * 14, padY, 0.42, familyColors, 3));
  for (let frond = 0; frond < 5; frond++) {
    const fernX = edgeAt(height) + direction * random.uniform(-90, -10);
    live.push(
      pivot(fernX, height - 2, "forest-sway", fern(fernX, height - 2, random.uniform(90, 140), -90 - direction * random.uniform(-15, 45), theme.fern, random, 12, 0.95), -frond * 1.7),
    );
  }
  live.push(mushroomFamily(random, prefix, edgeAt(height - 30) - direction * 26, height - 10, 1.3, familyColors, 5, height + 6));

  return {
    still: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${TRUNK_VIEW_BOX}" width="${TRUNK_WIDTH}" height="${TRUNK_HEIGHT}">${still.join("")}</svg>\n`,
    live: live.join(""),
  };
}

const cache = new Map<string, TrunkDrawing>();

/** A trunk, drawn once per server process: it never changes between requests. */
export function trunkDrawing(ambiance: ForestAmbiance, side: TrunkSide): TrunkDrawing {
  const key = `${ambiance}-${side}`;
  let drawing = cache.get(key);
  if (!drawing) {
    drawing = drawTrunk(ambiance, side);
    cache.set(key, drawing);
  }
  return drawing;
}

/** Where the still layer of a trunk is served from. */
export function trunkFile(ambiance: ForestAmbiance, side: TrunkSide): string {
  return `tronc-${ambiance}-${side === "left" ? "gauche" : "droite"}.svg`;
}
