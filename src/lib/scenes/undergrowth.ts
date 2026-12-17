import type { ForestAmbiance } from "@/lib/ambiance";
import { glowworm, ladybug, snail, spiderWeb } from "@/lib/scenes/creatures";
import { DUSK_CUSHION, DUSK_TOADSTOOL, MORNING_TOADSTOOL, NIGHT_CUSHION, ringToadstool } from "@/lib/scenes/foret";
import { CUSHION, cushion, cushionMound, mushroomFamily, pivot, toadstoolDefs, type CushionColors, type Point, type ToadstoolColors } from "@/lib/scenes/moss-kit";
import { createRandom, fern, fmt } from "@/lib/scenes/svg-kit";

/*
 * The undergrowth of a forest ambiance on a phone. Too narrow a window has no
 * room for the trunks (see forest-trunks.tsx), so the forest grows on the page
 * instead: moss and mushrooms on the edges of the cards, a ladybug, a spider
 * web, and along the bottom of the screen a band of ferns with a cut stump on
 * its roots. Each piece is drawn around its own anchor (its base line at y=0)
 * and placed by the page; see forest-undergrowth.tsx.
 */

export type UndergrowthPiece = {
  /** The box drawn, in the piece's own units: one unit is one CSS pixel at scale 1. */
  viewBox: [number, number, number, number];
  markup: string;
};

export type Undergrowth = {
  heroMoss: UndergrowthPiece;
  heroFungi: UndergrowthPiece;
  cornerFungi: UndergrowthPiece;
  listMoss: UndergrowthPiece;
  listFungi: UndergrowthPiece;
  /** The ladybug walking on the list's top edge; a pair of glowworms at night. */
  listCritter: UndergrowthPiece;
  web: UndergrowthPiece;
  ground: UndergrowthPiece;
  stump: UndergrowthPiece;
};

type Theme = {
  cushion: CushionColors;
  toadstool: ToadstoolColors;
  fern: string;
  web: string;
  spider: string;
  bark: string;
  barkLight: string;
  barkDark: string;
  face: string;
  ring: string;
  night: boolean;
};

const THEMES: Record<ForestAmbiance, Theme> = {
  souche: {
    cushion: DUSK_CUSHION,
    toadstool: DUSK_TOADSTOOL,
    fern: "#5f8f55",
    web: "#b9a7ad",
    spider: "#3a2b2b",
    bark: "#6f5f56",
    barkLight: "#a08d80",
    barkDark: "#463830",
    face: "#dcbd9f",
    ring: "#a8836a",
    night: false,
  },
  papillons: {
    cushion: CUSHION,
    toadstool: MORNING_TOADSTOOL,
    fern: "#5d8f4c",
    web: "#b9a7ad",
    spider: "#3a2b2b",
    bark: "#7d6b5f",
    barkLight: "#a8968a",
    barkDark: "#4a3c34",
    face: "#e4c9aa",
    ring: "#b08d70",
    night: false,
  },
  // Under the moon the bark is a little lighter than the trunks': on the dark
  // ground of a phone, the stump would otherwise sink into the night.
  cercle: {
    cushion: NIGHT_CUSHION,
    toadstool: ringToadstool("APPLIED"),
    fern: "#3f6e4f",
    web: "#e6eef0",
    spider: "#151210",
    bark: "#54473e",
    barkLight: "#7d6c60",
    barkDark: "#2c2420",
    face: "#9a8068",
    ring: "#6a5442",
    night: true,
  },
};

const familyColors = (theme: Theme) => ({ toadstool: theme.toadstool, cushion: theme.cushion, spore: "#fff6e0" });

/** A small tuft of moss, three balls on a shadow. */
function tuft(x: number, y: number, size: number, colors: CushionColors): string {
  return (
    `<ellipse cx="${fmt(x)}" cy="${fmt(y + 1)}" rx="${fmt(size * 1.3)}" ry="${fmt(size * 0.7)}" fill="${colors.shadow}"/>` +
    `<circle cx="${fmt(x - size * 0.6)}" cy="${fmt(y - size * 0.1)}" r="${fmt(size * 0.6)}" fill="${colors.body}"/>` +
    `<circle cx="${fmt(x + size * 0.5)}" cy="${fmt(y - size * 0.2)}" r="${fmt(size * 0.7)}" fill="${colors.body}"/>` +
    `<circle cx="${fmt(x)}" cy="${fmt(y - size * 0.5)}" r="${fmt(size * 0.55)}" fill="${colors.light}"/>`
  );
}

const cubic = (start: Point, control1: Point, control2: Point, end: Point, progress: number): Point => {
  const rest = 1 - progress;
  return [0, 1].map(
    (axis) => rest ** 3 * start[axis] + 3 * rest ** 2 * progress * control1[axis] + 3 * rest * progress ** 2 * control2[axis] + progress ** 3 * end[axis],
  ) as Point;
};

/*
 * The stump. Its base flares into five roots, part of the trunk's own outline
 * as in a drawn stump: one on each side, three toward us, rounded at their
 * ends, with a narrow hollow between two of them. A ridge of light and a
 * groove run down each root from the trunk, so the bark reads as one piece.
 */
const STUMP_OUTLINE =
  "M-46 -104 C-48 -70 -50 -46 -56 -30 C-64 -16 -80 -8 -98 -2 C-104 0 -104 6 -96 6 C-84 6 -72 4 -64 0 Q-60 -3 -56 0 " +
  "C-54 6 -50 12 -42 13 C-34 14 -28 8 -24 3 Q-20 -1 -16 2 C-12 10 -6 17 4 17 C14 17 20 10 24 3 Q28 -1 32 2 " +
  "C36 8 42 13 50 12 C56 11 60 6 62 1 Q65 -3 69 -1 C82 1 100 1 112 2 C120 3 121 -3 114 -5 C96 -10 70 -18 58 -30 " +
  "C50 -46 48 -70 46 -104 A46 12 0 0 1 -46 -104Z";

const ROOT_SHADING = [
  { ridge: "M-40 -40 C-52 -24 -72 -10 -94 0", groove: "M-58 -24 C-58 -12 -57 -5 -56 -1" },
  { ridge: "M-30 -30 C-35 -16 -39 -3 -40 8", groove: "M-20 -26 C-19 -14 -17 -5 -16 0" },
  { ridge: "M-3 -34 C-1 -16 1 0 3 12", groove: "M29 -28 C30 -16 31 -6 32 0" },
  { ridge: "M30 -32 C36 -16 43 -3 48 7", groove: "M62 -22 C64 -12 66 -5 68 -2" },
  { ridge: "M56 -22 C72 -13 92 -6 110 -2", groove: "M60 -10 C76 -5 92 -2 106 -1" },
];

/** Moss climbing the long right root, thick on the ground and thinning up the trunk's flank. */
function climbingMoss(ambiance: ForestAmbiance, colors: CushionColors): string {
  const random = createRandom(ambiance.length * 13 + 5);
  const edge: Point[] = [];
  for (let step = 0; step <= 40; step++) edge.push(cubic([112, -4], [96, -10], [70, -18], [58, -30], step / 40));
  for (let step = 1; step <= 14; step++) edge.push(cubic([58, -30], [54, -38], [51, -46], [50, -56], step / 14));
  const last = edge.length - 1;
  const free: Point[] = edge.map(([x, y], index) => {
    const previous = edge[Math.max(0, index - 1)];
    const next = edge[Math.min(last, index + 1)];
    const tangentX = next[0] - previous[0];
    const tangentY = next[1] - previous[1];
    const length = Math.hypot(tangentX, tangentY) || 1;
    // The normal that points up, away from the root.
    const flip = -tangentX / length > 0 ? -1 : 1;
    const thickness = 1.5 + 6 * (1 - index / last) ** 1.2;
    return [x + (tangentY / length) * thickness * flip, y + (-tangentX / length) * thickness * flip];
  });
  const attached = edge.map(([x, y], index) => [x - (index > 40 ? 3 : 0), y + 5 + 3 * (1 - index / last)] as Point);
  return cushion(random, attached, free, 1, { colors, size: [4, 7], spacing: 1.1, lightRatio: 0.5 });
}

function drawStump(ambiance: ForestAmbiance, theme: Theme): string {
  const prefix = `undergrowth-${ambiance}-stump`;
  const random = createRandom(ambiance.length * 31 + 7);
  const top = -104;
  const radiusX = 46;
  const radiusY = 12;
  const rim = (angle: number): Point => [radiusX * Math.cos(angle), top + radiusY * Math.sin(angle)];
  const light = (path: string) => `<path d="${path}" stroke="${theme.barkLight}" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".45"/>`;
  const groove = (path: string, width = 1.5) => `<path d="${path}" stroke="${theme.barkDark}" stroke-width="${fmt(width)}" stroke-linecap="round" fill="none" opacity=".45"/>`;

  const parts = [
    `<defs>${toadstoolDefs(prefix, theme.toadstool)}<linearGradient id="${prefix}-bark" x2="1"><stop offset="0" stop-color="${theme.barkDark}"/><stop offset=".3" stop-color="${theme.barkLight}"/><stop offset=".6" stop-color="${theme.bark}"/><stop offset="1" stop-color="${theme.barkDark}"/></linearGradient></defs>`,
    // its shadow on the ground, between the roots
    `<ellipse cx="6" cy="6" rx="96" ry="9" fill="${theme.cushion.shadow}" opacity=".55"/>`,
    `<path d="${STUMP_OUTLINE}" fill="url(#${prefix}-bark)"/>`,
    ...ROOT_SHADING.map(({ ridge, groove: line }) => light(ridge) + groove(line)),
  ];
  for (let line = 0; line < 7; line++) {
    const x = -36 + line * 12 + random.uniform(-3, 3);
    const spread = x * 0.18;
    parts.push(
      groove(
        `M${fmt(x)} ${fmt(top + radiusY * 0.9)} C${fmt(x + random.uniform(-3, 3))} -70 ${fmt(x + spread)} -40 ${fmt(x + spread * 1.6)} ${fmt(-random.uniform(4, 16))}`,
        random.uniform(1, 1.8),
      ),
    );
  }
  parts.push(climbingMoss(ambiance, theme.cushion));
  // the cut face and its rings
  parts.push(`<ellipse cx="0" cy="${top}" rx="${radiusX}" ry="${radiusY}" fill="${theme.barkDark}"/>`);
  parts.push(`<ellipse cx="0" cy="${fmt(top - 0.6)}" rx="${radiusX - 4}" ry="${fmt(radiusY - 1.6)}" fill="${theme.face}"/>`);
  for (const ratio of [0.78, 0.58, 0.4, 0.22]) {
    parts.push(
      `<ellipse cx="${fmt(-3 * ratio)}" cy="${fmt(top - 0.6)}" rx="${fmt((radiusX - 4) * ratio)}" ry="${fmt((radiusY - 1.6) * ratio)}" fill="none" stroke="${theme.ring}" stroke-width="1.1" opacity=".8"/>`,
    );
  }
  parts.push(`<path d="M-2 ${top} L-30 ${top + 4}" stroke="${theme.ring}" stroke-width="1" opacity=".7"/>`);
  // moss on the back of the face, and draping over its front left
  const back: Point[] = Array.from({ length: 25 }, (_, step) => rim(Math.PI + (Math.PI * 0.62 * step) / 24));
  parts.push(
    cushion(
      random,
      back.map(([x, y]) => [x * 0.9, y + 2] as Point),
      back.map(([x, y], step) => [x, y - 6 - 4 * Math.sin((Math.PI * step) / 24)] as Point),
      -1,
      { colors: theme.cushion, size: [5, 8], spacing: 1.2 },
    ),
  );
  const front: Point[] = Array.from({ length: 25 }, (_, step) => rim(Math.PI - (Math.PI * 0.42 * step) / 24));
  parts.push(
    cushion(
      random,
      front.map(([x, y]) => [x * 0.86, y - 3] as Point),
      front.map(([x, y], step) => [x - 2, y + 10 + 14 * Math.sin((Math.PI * step) / 24) ** 0.7] as Point),
      1,
      { colors: theme.cushion, size: [5, 8], spacing: 1.2 },
    ),
  );
  parts.push(mushroomFamily(random, prefix, 12, top - 2, 0.62, familyColors(theme), 3, top + 4));
  parts.push(pivot(64, 2, "forest-sway", fern(64, 2, 58, -62, theme.fern, random, 10, 0.9)));
  // moss settled in the hollows between the roots
  parts.push(tuft(-56, 2, 4, theme.cushion), tuft(-16, 4, 4, theme.cushion), tuft(32, 4, 4, theme.cushion), tuft(69, 1, 3.5, theme.cushion));
  // a family on the ground, past the tip of the long root
  parts.push(`<g transform="translate(44 12) scale(.85)">${mushroomFamily(random, prefix, 74, 1, 0.5, familyColors(theme), 3, 6)}</g>`);
  parts.push(theme.night ? glowworm(-26, -70, 0.6) + glowworm(30, -50, 1.8) : ladybug(24, -58, 8, 250, [1, 1]));
  return parts.join("");
}

/** The band along the bottom of the screen: ferns, a long moss cushion, mushrooms and a snail. */
function drawGround(ambiance: ForestAmbiance, theme: Theme, width: number): string {
  const prefix = `undergrowth-${ambiance}-ground`;
  const random = createRandom(ambiance.length * 97 + 1003);
  const parts = [`<defs>${toadstoolDefs(prefix, theme.toadstool)}</defs>`];
  for (let index = 0; index * 47 < width; index++) {
    const x = 8 + index * 47 + random.uniform(-10, 10);
    parts.push(pivot(x, 120, "forest-sway", fern(x, 120, random.uniform(55, 95), -90 + random.uniform(-38, 38), theme.fern, random, 11, 0.9), -index * 1.3));
  }
  parts.push(cushionMound(random, width / 2, 104, width + 40, 22, { colors: theme.cushion, floor: 124 }));
  parts.push(mushroomFamily(random, prefix, 318, 104, 0.6, familyColors(theme), 3, 124));
  parts.push(theme.night ? glowworm(150, 92, 0) + glowworm(250, 86, 1.2) + glowworm(205, 70, 2.1) : snail(205, 103, 13, 1));
  parts.push(`<rect x="-20" y="118" width="${width + 40}" height="12" fill="${theme.cushion.shadow}"/>`);
  return parts.join("");
}

/** How wide the ground band is drawn: the widest phone, and a little more. */
export const GROUND_WIDTH = 480;

function drawUndergrowth(ambiance: ForestAmbiance): Undergrowth {
  const theme = THEMES[ambiance];
  const family = familyColors(theme);
  const random = createRandom(ambiance.length * 97 + 3);
  const prefix = (piece: string) => `undergrowth-${ambiance}-${piece}`;
  const listMoss = cushionMound(random, 45, 0, 90, 11, { colors: theme.cushion, floor: 2 });
  const heroMoss = cushionMound(random, 75, 0, 150, 14, { colors: theme.cushion, floor: 2 });
  const heroFungi = mushroomFamily(random, prefix("hero"), 0, 0, 0.62, family, 3, 2);
  const listFungi = mushroomFamily(random, prefix("list"), 0, 0, 0.95, family, 4, 2);
  const cornerFungi = mushroomFamily(createRandom(ambiance.length * 41 + 9), prefix("corner"), 0, 0, 0.95, family, 4, 2);
  return {
    heroMoss: { viewBox: [-4, -20, 158, 27], markup: heroMoss },
    heroFungi: { viewBox: [-28, -40, 56, 47], markup: `<defs>${toadstoolDefs(prefix("hero"), theme.toadstool)}</defs>${heroFungi}` },
    cornerFungi: { viewBox: [-48, -62, 92, 70], markup: `<defs>${toadstoolDefs(prefix("corner"), theme.toadstool)}</defs>${cornerFungi}` },
    listMoss: { viewBox: [-4, -17, 98, 24], markup: listMoss },
    listFungi: { viewBox: [-48, -62, 92, 70], markup: `<defs>${toadstoolDefs(prefix("list"), theme.toadstool)}</defs>${listFungi}` },
    listCritter: theme.night
      ? { viewBox: [-8, -16, 30, 24], markup: glowworm(0, 0, 0) + glowworm(14, -8, 1) }
      : { viewBox: [-19, -19, 38, 38], markup: ladybug(0, 0, 9, 270, [1, 1]) },
    web: { viewBox: [-28, -28, 56, 86], markup: spiderWeb(0, 0, 26, { color: theme.web, spiderColor: theme.spider }) },
    ground: { viewBox: [0, 28, GROUND_WIDTH, 102], markup: drawGround(ambiance, theme, GROUND_WIDTH) },
    stump: { viewBox: [-106, -146, 240, 168], markup: drawStump(ambiance, theme) },
  };
}

const cache = new Map<ForestAmbiance, Undergrowth>();

/** The undergrowth of an ambiance, drawn once per server process. */
export function undergrowth(ambiance: ForestAmbiance): Undergrowth {
  let drawing = cache.get(ambiance);
  if (!drawing) {
    drawing = drawUndergrowth(ambiance);
    cache.set(ambiance, drawing);
  }
  return drawing;
}
