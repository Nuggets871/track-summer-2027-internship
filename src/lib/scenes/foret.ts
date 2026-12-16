/**
 * The three forest scenes. Each one draws the same model as the garden (one
 * figure per application, in the order of the journey) in its own world:
 *
 * - souche: toadstools growing on a fallen mossy log, at dusk;
 * - papillons: from the egg and the chrysalis to the butterfly on its flower;
 * - cercle: a fairy ring of glowing toadstools under the moon.
 *
 * The scenes are alive (see creatures.ts): every figure is a link to its
 * application, and small creatures go about their business
 * around them. Their colours are their own: the forest ambiances do not
 * follow the palette.
 */
import { chrysalis, createRandom, escapeXml, farTrees, fern, fmt, foxglove, glowGradient } from "@/lib/scenes/svg-kit";
import {
  BRACKET,
  CUSHION,
  bracketGroup,
  cushion,
  cushionMound,
  mushroomFamily,
  pivot,
  toadstool,
  toadstoolDefs,
  type CushionColors,
  type Point,
  type ToadstoolColors,
} from "@/lib/scenes/moss-kit";
import {
  ant,
  bee,
  dragonfly,
  driftingFirefly,
  flutteringButterfly,
  ladybug,
  moth,
  snail,
  stage,
  twinkle,
  type StageDetail,
  type WingColors,
} from "@/lib/scenes/creatures";
import { groupLabel, type SceneModel, type SceneSlot, type SceneStage } from "@/lib/scenes/pipeline";
import type { SceneDrawing } from "@/lib/scenes/types";

/** Who each figure is, for its accessible name, by application id. */
export type SceneDetails = Record<string, StageDetail>;

function detailOf(details: SceneDetails, slot: SceneSlot): StageDetail {
  return details[slot.applicationId] ?? { company: "Candidature", status: groupLabel(slot.stage, 1), note: "" };
}

function groupLabels(model: SceneModel, slotX: (index: number) => number, y: number, color: string, size = 12): string {
  return model.groups
    .map((group, groupIndex) => {
      const center = (slotX(group.first) + slotX(group.last)) / 2;
      let markup = `<text x="${fmt(center)}" y="${fmt(y)}" text-anchor="middle" fill="${color}" font-size="${size}" font-weight="500">${escapeXml(group.label)}</text>`;
      if (groupIndex < model.groups.length - 1) {
        const separator = (slotX(group.last) + slotX(group.last + 1)) / 2;
        markup += `<path d="M${fmt(separator)} ${fmt(y - 14)}V${fmt(y + 6)}" stroke="${color}" stroke-opacity=".35"/>`;
      }
      return markup;
    })
    .join("");
}

/**
 * The forest scenes are drawn on a canvas much wider than any hero, with
 * their figures anchored on the right (in the middle for the ring), so the
 * hero crops the sides and only its height sets the scale: a wide window
 * shows more forest, never bigger mushrooms. Coordinates below are those of
 * the 1120-wide mock-ups, moved by SHIFT.
 */
const CANVAS = 2400;
const SHIFT = CANVAS - 1120;
/** Far trees keep the mock-ups' density over the wider canvas. */
const dense = (count: number) => Math.round((count * CANVAS) / 1120);

const sentText = (count: number) =>
  `<tspan font-size="17" font-weight="600">${count}</tspan> envoyée${count > 1 ? "s" : ""} en tout`;

/** The ground line of a mock-up, a cubic curve over its 1120 units, flat on the extra canvas to its left. */
function groundCurve(height: number, [start, first, second, end]: [number, number, number, number]) {
  return (x: number) => {
    const progress = Math.min(1, Math.max(0, (x - SHIFT) / 1120));
    const rest = 1 - progress;
    return rest ** 3 * (height - start) + 3 * rest ** 2 * progress * (height - first) + 3 * rest * progress ** 2 * (height - second) + progress ** 3 * (height - end);
  };
}

/** A mound of ground under a moss cushion with a cloud edge. */
function mossGround(height: number, groundY: (x: number) => number, colors: CushionColors, under: string, seed: number): string {
  const random = createRandom(seed);
  const xs: number[] = [];
  for (let x = -10; x <= CANVAS + 14; x += 6) xs.push(x);
  const path = `M-10 ${height + 10} ` + xs.map((x) => `L${x} ${fmt(groundY(x))}`).join(" ") + ` V${height + 10}Z`;
  return (
    `<path d="${path}" fill="${colors.shadow}"/><rect y="${height - 26}" width="${CANVAS}" height="26" fill="${under}" opacity=".55"/>` +
    cushion(
      random,
      xs.map((x) => [x, groundY(x) + 18] as Point),
      xs.map((x) => [x, groundY(x) - 3] as Point),
      -1,
      { colors, size: [7, 12], spacing: 3 },
    )
  );
}

function swayingFern(x: number, y: number, length: number, angle: number, color: string, random: ReturnType<typeof createRandom>, leaflets: number, opacity: number, delay: number): string {
  return pivot(x, y, "forest-sway", fern(x, y, length, angle, color, random, leaflets, opacity), delay);
}

const TOADSTOOL_PINK: ToadstoolColors = {
  cap: "#e48aae",
  capLight: "#f7c4d6",
  capDark: "#b85480",
  cap2: "#e9c9a4",
  cap2Light: "#f8e6cc",
  cap2Dark: "#b98e67",
  gills: "#f6e2d8",
  gillsLine: "#d9b9ab",
  stem: "#f4ebdf",
  stemLight: "#fffaf2",
  stemShade: "#d8c7b6",
  wart: "#fff8f0",
};

// ======================================================================
// La souche au crépuscule
// ======================================================================

export const DUSK_TOADSTOOL: ToadstoolColors = {
  cap: "#d9799e",
  capLight: "#f2b6cb",
  capDark: "#a54a72",
  cap2: "#e9a160",
  cap2Light: "#ffd9a3",
  cap2Dark: "#b5653c",
  gills: "#f6dccf",
  gillsLine: "#d8b3a6",
  stem: "#f7eee4",
  stemLight: "#fffaf3",
  stemShade: "#e2d3c6",
  wart: "#fff6f0",
};
const DUSK_FADED: ToadstoolColors = {
  cap: "#c9b8ae",
  capLight: "#e3d8d1",
  capDark: "#9e8c82",
  cap2: "#c9b8ae",
  cap2Light: "#e3d8d1",
  cap2Dark: "#9e8c82",
  gills: "#e7dcd3",
  gillsLine: "#cbbdb2",
  stem: "#e9e0d7",
  stemLight: "#f4eee8",
  stemShade: "#d2c5b9",
  wart: "#f3ece6",
};
export const DUSK_CUSHION: CushionColors = { shadow: "#5f8a4b", body: "#86ad62", light: "#a8c981", dot: "#729b55", fleck: "#f1dcb0" };
const DUSK_WING: WingColors = { wing: "#f3c1d4", wingDark: "#e39ab9", edge: "#7b3a5a", body: "#4a2c38" };
const DUSK_MOTH: WingColors = { wing: "#f4e2cf", wingDark: "#e6c9ae", edge: "#8f6a55", body: "#5e463a" };

export function drawLog(model: SceneModel, prefix: string, details: SceneDetails): SceneDrawing {
  const width = CANVAS;
  const height = 430;
  const random = createRandom(11);
  const ink = "#22382c";
  const logRight = 1104 + SHIFT;
  const logTop = 332;
  const logBottom = 398;
  const slot = 90;
  const slotCount = Math.max(model.slots.length, 3);
  const logLeft = logRight - 24 - slot * slotCount;
  const slotX = (index: number) => logLeft + 24 + slot * (index + 0.5);
  const lastX = slotX(slotCount - 1);
  const pink = `${prefix}-pink`;
  const faded = `${prefix}-faded`;
  const groundY = groundCurve(height, [28, 50, 30, 46]);

  const parts = [
    "<defs>" +
      `<linearGradient id="${prefix}-sky" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f7e6ec"/><stop offset=".55" stop-color="#efc9d8"/><stop offset="1" stop-color="#e4b3c8"/></linearGradient>` +
      `<linearGradient id="${prefix}-log" x2="0" y2="1"><stop offset="0" stop-color="#8b766b"/><stop offset=".5" stop-color="#6c5a51"/><stop offset="1" stop-color="#4b3d36"/></linearGradient>` +
      `<linearGradient id="${prefix}-mist" x2="0" y2="1"><stop offset="0" stop-color="#f7e6ec" stop-opacity="0"/><stop offset="1" stop-color="#f7e6ec" stop-opacity=".85"/></linearGradient>` +
      glowGradient(`${prefix}-gold`, "#ffe6a8", 0.9) +
      glowGradient(`${prefix}-rose`, "#ffd3e3", 0.8) +
      glowGradient(`${prefix}-fly`, "#fff1b8", 0.9) +
      toadstoolDefs(pink, DUSK_TOADSTOOL) +
      toadstoolDefs(faded, DUSK_FADED) +
      "</defs>",
    `<rect width="${width}" height="${height}" fill="url(#${prefix}-sky)"/>`,
    `<circle class="forest-glow" cx="${fmt(lastX)}" cy="120" r="210" fill="url(#${prefix}-gold)" opacity=".75"/>`,
    farTrees(random, width, height, "#c99db1", dense(9), 0.35, 16, 34),
    `<rect y="200" width="${width}" height="230" fill="url(#${prefix}-mist)"/>`,
    farTrees(random, width, height, "#a98095", dense(6), 0.35, 26, 44),
    mossGround(height, groundY, DUSK_CUSHION, "#4b6e3c", 12),
    // the fallen log, its cut end on the left with the rings
    `<path d="M${fmt(logLeft)} ${logTop} H${logRight - 20} Q${logRight + 14} ${(logTop + logBottom) / 2} ${logRight - 20} ${logBottom} H${fmt(logLeft)}Z" fill="url(#${prefix}-log)"/>`,
  ];
  for (let ring = 0; ring < 7; ring++) {
    const y = logTop + 8 + ring * 8.5;
    parts.push(
      `<path d="M${fmt(logLeft + 30)} ${fmt(y)} Q${fmt((logLeft + logRight) / 2)} ${fmt(y + random.uniform(-3, 3))} ${logRight - 30} ${fmt(y)}" stroke="#3f332d" stroke-width="1" opacity=".3" fill="none"/>`,
    );
  }
  parts.push(`<ellipse cx="${fmt(logLeft)}" cy="${(logTop + logBottom) / 2}" rx="20" ry="${(logBottom - logTop) / 2}" fill="#c9a98f"/>`);
  for (const radius of [14, 9, 4]) {
    parts.push(`<ellipse cx="${fmt(logLeft)}" cy="${(logTop + logBottom) / 2}" rx="${fmt(radius * 0.62)}" ry="${fmt(radius * 1.5)}" fill="none" stroke="#8d6f5c" stroke-width="1.2"/>`);
  }
  // a cloud of moss along the back of the log
  const logXs: number[] = [];
  for (let x = logLeft + 6; x <= logRight - 14; x += 4) logXs.push(x);
  parts.push(
    cushion(
      random,
      logXs.map((x) => [x, logTop + 8] as Point),
      logXs.map((x) => [x, logTop - 5 - 3 * Math.sin((Math.PI * (x - logLeft)) / (logRight - logLeft))] as Point),
      -1,
      { colors: DUSK_CUSHION, size: [6, 10] },
    ),
  );
  for (let frond = 0; frond * 190 < logRight - logLeft - 60; frond++) {
    parts.push(swayingFern(logLeft + 30 + frond * 190, logTop - 2, random.uniform(40, 62), -90 + random.uniform(-50, 50), "#5f8f4d", random, 9, 0.9, -frond * 1.6));
  }
  parts.push(groupLabels(model, slotX, logBottom - 22, "#fbefe6"));

  if (model.sentSpan) {
    // the firefly trail over the sent applications: the lights chase toward the last one
    const left = slotX(model.sentSpan.first) - 26;
    const right = slotX(model.sentSpan.last) + 30;
    const middle = Math.min((left + right) / 2, width - 100);
    const y = 96;
    let lit = 0;
    for (let step = 0; step < 25; step++) {
      const progress = step / 24;
      const pointX = left + (right - left) * progress;
      if (Math.abs(pointX - middle) < 92) continue;
      parts.push(driftingFirefly(pointX, y + 18 - Math.sin(progress * Math.PI) * 22, 1.6, "#fff6d0", `${prefix}-fly`, lit * 0.11, "forest-chase"));
      lit += 1;
    }
    parts.push(`<text x="${fmt(middle)}" y="${y + 2}" text-anchor="middle" fill="${ink}" font-size="14">${sentText(model.sentTotal)}</text>`);
  }

  const base = logTop - 2;
  parts.push(ladybug(logLeft + 120, logTop - 6, 7, 84, [1, 1]));
  parts.push(snail(logLeft - 112, groundY(logLeft - 112) - 1, 12, 1));
  if (model.slots.some((slotItem) => slotItem.stage === "OFFER")) parts.push(moth(lastX - 10, 132, 46, 0.55, DUSK_MOTH, { duration: 8 }));
  for (let index = 0; index < 12; index++) {
    parts.push(driftingFirefly(random.uniform(Math.max(40, logLeft + 60), width - 20), random.uniform(140, 320), random.uniform(1, 1.8), "#fff3c4", `${prefix}-fly`, -index * 0.9));
  }

  model.slots.forEach((slotItem, index) => {
    const x = slotX(index);
    const detail = detailOf(details, slotItem);
    const focusGlow = (cy: number, radius: number) => (slotItem.focus ? `<circle class="forest-glow" cx="${fmt(x)}" cy="${fmt(cy)}" r="${radius}" fill="url(#${prefix}-rose)"/>` : "");
    switch (slotItem.stage) {
      case "SAVED": {
        const figure = focusGlow(base - 10, 40) + pivot(x, base - 5, "forest-await", toadstool(random, pink, x, base, 9, 12, DUSK_TOADSTOOL, { openness: 0, warts: false, ring: false }));
        parts.push(stage(slotItem.applicationId, detail, figure, [x, base - 10, 22]));
        break;
      }
      case "PREPARING": {
        const figure =
          focusGlow(base - 18, 44) +
          pivot(x, base, "forest-breathe", toadstool(random, pink, x, base, 26, 20, DUSK_TOADSTOOL, { openness: 0.1, warts: false, ring: false }), -1) +
          pivot(x + 12, base, "forest-breathe", toadstool(random, pink, x + 12, base, 12, 10, DUSK_TOADSTOOL, { openness: 0, warts: false, ring: false }), -2);
        parts.push(stage(slotItem.applicationId, detail, figure, [x + 4, base - 16, 24]));
        break;
      }
      case "REJECTED": {
        const figure = `<g transform="rotate(78 ${fmt(x - 4)} ${fmt(base + 2)})">${toadstool(random, faded, x - 4, base + 2, 23, 26, DUSK_FADED, { openness: 0.9, warts: false, ring: false })}</g>`;
        parts.push(stage(slotItem.applicationId, detail, figure, [x + 6, base - 6, 22]));
        break;
      }
      case "APPLIED": {
        const stem = 58 + (index % 2) * 8;
        const figure =
          focusGlow(base - stem - 4, 60) +
          pivot(x, base, "forest-breathe", toadstool(random, pink, x, base, stem, 36, DUSK_TOADSTOOL, { lean: (index % 2) * 4 - 2, openness: 0.45, warts: false }), -index * 0.8);
        parts.push(stage(slotItem.applicationId, detail, figure, [x, base - stem * 0.6, 30]));
        break;
      }
      case "INTERVIEW": {
        const stem = 100 + (index % 2) * 10;
        const figure = focusGlow(base - stem - 4, 75) + pivot(x, base, "forest-breathe", toadstool(random, pink, x, base, stem, 50, DUSK_TOADSTOOL, { openness: 0.7 }), -index * 0.8);
        parts.push(stage(slotItem.applicationId, detail, figure, [x, base - stem * 0.6, 36]));
        break;
      }
      case "OFFER": {
        const figure =
          `<circle class="forest-glow" cx="${fmt(x)}" cy="${fmt(base - 150)}" r="110" fill="url(#${prefix}-gold)"/>` +
          pivot(x, base, "forest-breathe", toadstool(random, pink, x, base, 150, 76, DUSK_TOADSTOOL, { openness: 0.95, variant: "cap2" })) +
          flutteringButterfly(x + 6, base - 174, 0.95, DUSK_WING, { angle: -12, spread: 0.9, resting: true, bob: false }) +
          twinkle(x - 52, base - 196, 7, "#fff4d6") +
          twinkle(x + 48, base - 168, 5, "#fff4d6", 0.7) +
          twinkle(x - 34, base - 120, 4, "#fff4d6", 1.4);
        parts.push(stage(slotItem.applicationId, detail, figure, [x, base - 110, 54]));
        break;
      }
    }
  });
  return { width, height, body: parts.join(""), crop: { x: Math.max(0, logLeft - 30), y: 40, width: width - Math.max(0, logLeft - 30), height: 390 } };
}

// ======================================================================
// La métamorphose
// ======================================================================

const BUTTERFLY_WING: WingColors = { wing: "#f4b9cf", wingDark: "#e48fb2", edge: "#6a2f4c", body: "#3c2a33" };
const BUTTERFLY_BRIGHT: WingColors = { wing: "#f7a9c6", wingDark: "#df6f9d", edge: "#5c2241", body: "#33232b" };
const SHELL = { thread: "#7d8f70", shell: "#a8c48a", shine: "#e9f5d2", gold: "#e8c86a" };
const SHELL_DRY = { thread: "#9a9186", shell: "#c7bcae", shine: "#efe8de", gold: "#bfb3a3" };
export const MORNING_TOADSTOOL = TOADSTOOL_PINK;

export function drawButterflies(model: SceneModel, prefix: string, details: SceneDetails): SceneDrawing {
  const width = CANVAS;
  const height = 430;
  const random = createRandom(23);
  const ink = "#213a2d";
  const slotCount = Math.max(model.slots.length, 3);
  const slotX = (index: number) => 1061 + SHIFT - 94 * (slotCount - 1 - index);
  const firstX = slotX(0);
  const lastX = slotX(slotCount - 1);
  const branchStart = Math.max(40, firstX - 18);
  const branchY = (x: number) => 74 + (CANVAS - x) * 0.035 + Math.sin(x / 70) * 4;
  const thickness = (x: number) => 7 + (x - branchStart) / 80;
  const mossDepth = (x: number) => (2 + (x - branchStart) / 70) * Math.min(1, (x - branchStart) / 40);
  const mossTop = (x: number) => branchY(x) - thickness(x) - mossDepth(x);
  const groundY = groundCurve(height, [22, 46, 32, 76]);
  const familyColors = { toadstool: TOADSTOOL_PINK, cushion: CUSHION, spore: "#fff6e0" };
  const toadstools = `${prefix}-ts`;

  const parts = [
    "<defs>" +
      `<linearGradient id="${prefix}-sky" x2="0" y2="1"><stop offset="0" stop-color="#eef4e6"/><stop offset=".6" stop-color="#f4e4e8"/><stop offset="1" stop-color="#f1d3de"/></linearGradient>` +
      `<linearGradient id="${prefix}-ray" x1="1" x2="0"><stop offset="0" stop-color="#fffdf2" stop-opacity=".75"/><stop offset="1" stop-color="#fffdf2" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="${prefix}-wood" x2="0" y2="1"><stop offset="0" stop-color="#9a877a"/><stop offset=".5" stop-color="#7b6a60"/><stop offset="1" stop-color="#55463d"/></linearGradient>` +
      glowGradient(`${prefix}-glow`, "#fff2c9", 0.95) +
      glowGradient(`${prefix}-fly`, "#fff6d6", 0.9) +
      toadstoolDefs(toadstools, TOADSTOOL_PINK) +
      "</defs>",
    `<rect width="${width}" height="${height}" fill="url(#${prefix}-sky)"/>`,
    farTrees(random, width, height, "#b8c9ad", dense(10), 0.45, 14, 30),
    farTrees(random, width, height, "#9fb595", dense(5), 0.35, 24, 40),
  ];
  for (let ray = 0; ray < 4; ray++) {
    const start = 760 + SHIFT + ray * 110;
    parts.push(
      `<g class="forest-ray" style="animation-delay:${(-ray * 2.1).toFixed(1)}s"><path d="M${start} 0 L${start + 70} 0 L${start - 260} ${height} L${start - 380} ${height}Z" fill="url(#${prefix}-ray)" opacity="${(0.35 - ray * 0.05).toFixed(2)}"/></g>`,
    );
  }

  // the branch reaching in from the right, with its bark lines
  const points: Point[] = [];
  for (let x = CANVAS + 10; x > branchStart; x -= 10) points.push([x, branchY(x)]);
  const upper = points.map(([x, y]) => `L${fmt(x)} ${fmt(y - thickness(x))}`).join(" ");
  const lower = [...points]
    .reverse()
    .map(([x, y]) => `L${fmt(x)} ${fmt(y + thickness(x))}`)
    .join(" ");
  parts.push(
    `<path d="M${CANVAS + 10} ${fmt(branchY(CANVAS + 10) - 22)} ${upper} Q${fmt(branchStart - 14)} ${fmt(branchY(branchStart))} ${fmt(branchStart)} ${fmt(branchY(branchStart) + 7)} ${lower}Z" fill="url(#${prefix}-wood)"/>`,
  );
  for (let line = 0; line < 3; line++) {
    const offset = -0.4 + line * 0.4;
    const path = "M" + points.map(([x, y]) => `${fmt(x)} ${fmt(y + thickness(x) * offset + Math.sin(x / 19 + line) * 1.2)}`).join(" L");
    parts.push(`<path d="${path}" stroke="#4a3c34" stroke-width=".9" fill="none" opacity=".45" stroke-dasharray="${30 + line * 9} ${6 + line * 3}"/>`);
  }
  // a little family grows out of the moss: drawn first, its foot is hidden by the coat
  const familyX = Math.max(branchStart + 60, lastX - 200);
  parts.push(mushroomFamily(random, toadstools, familyX, mossTop(familyX) + 4, 0.42, familyColors, 3));
  const branchXs: number[] = [];
  for (let x = branchStart + 4; x <= CANVAS + 16; x += 4) branchXs.push(x);
  parts.push(
    cushion(
      random,
      branchXs.map((x) => [x, branchY(x) - thickness(x) * 0.25] as Point),
      branchXs.map((x) => [x, mossTop(x)] as Point),
      -1,
      { size: [6, 10], spacing: 2 },
    ),
  );
  [lastX - 541, lastX - 301, lastX - 61]
    .filter((x) => x > branchStart + 30)
    .forEach((x, index) => parts.push(swayingFern(x, branchY(x) - thickness(x) - 4, random.uniform(26, 40), -90 + random.uniform(-50, 50), "#6d9a56", random, 8, 1, -index * 2.3)));
  // soft curls of moss hanging between the first figures
  const curls = [...Array.from({ length: Math.min(3, slotCount - 1) }, (_, index) => (slotX(index) + slotX(index + 1)) / 2), lastX + 23];
  curls.forEach((x, index) => {
    const length = random.uniform(14, 26);
    const top = branchY(x) + thickness(x) - 2;
    parts.push(pivot(x, top, "forest-sway", `<path d="M${fmt(x)} ${fmt(top)} q4 ${fmt(length * 0.5)} 0 ${fmt(length)}" stroke="${CUSHION.shadow}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`, -index * 1.3));
  });
  parts.push(bracketGroup(random, lastX + 47, branchY(lastX + 47) + thickness(lastX + 47) - 4, -1, BRACKET, [26, 18]).markup);

  // the ground, its ferns and two families of mushrooms
  parts.push(mossGround(height, groundY, CUSHION, "#3f6634", 24));
  for (let frond = 0; frond < 6; frond++) {
    parts.push(
      swayingFern(random.uniform(Math.max(40, firstX + 120), lastX + 19), height - random.uniform(30, 52), random.uniform(50, 80), -90 + random.uniform(-60, 60), "#5f8f4d", random, 10, 0.9, -frond * 1.1),
    );
  }
  for (const [x, scale, count] of [
    [firstX + 36, 0.8, 4],
    [lastX + 34, 0.62, 3],
  ]) {
    parts.push(mushroomFamily(random, toadstools, x, groundY(x) + 2, scale, familyColors, count, groundY(x) + 24));
  }

  // Where each figure sits, for the path of light.
  const figureY: number[] = [];
  const figures: string[] = [];
  model.slots.forEach((slotItem, index) => {
    const x = slotX(index);
    const hang = branchY(x) + thickness(x);
    const detail = detailOf(details, slotItem);
    const rankOf = (stageKey: SceneStage) => model.slots.slice(0, index).filter((other) => other.stage === stageKey).length;
    const focusGlow = (cy: number, radius: number) => (slotItem.focus ? `<circle class="forest-glow" cx="${fmt(x)}" cy="${fmt(cy)}" r="${radius}" fill="url(#${prefix}-glow)"/>` : "");
    switch (slotItem.stage) {
      case "SAVED": {
        figureY.push(hang + 40);
        const leaf =
          `<path d="M${fmt(x)} ${fmt(hang)} V${fmt(hang + 18)}" stroke="#6d9a56" stroke-width="1.4"/>` +
          `<path d="M${fmt(x)} ${fmt(hang + 18)} C${fmt(x - 20)} ${fmt(hang + 24)} ${fmt(x - 18)} ${fmt(hang + 48)} ${fmt(x)} ${fmt(hang + 56)} C${fmt(x + 18)} ${fmt(hang + 48)} ${fmt(x + 20)} ${fmt(hang + 24)} ${fmt(x)} ${fmt(hang + 18)}Z" fill="#8fb86a"/>`;
        const eggs = (
          [
            [x - 4, hang + 34],
            [x + 4, hang + 36],
            [x, hang + 42],
          ] as Point[]
        )
          .map(([eggX, eggY]) => `<circle cx="${fmt(eggX)}" cy="${fmt(eggY)}" r="2.6" fill="#fbf6ea" stroke="#d9cdb7" stroke-width=".6"/>`)
          .join("");
        const figure = focusGlow(hang + 38, 40) + pivot(x, hang, "forest-pendulum", leaf + pivot(x, hang + 37, "forest-await", eggs), -1.2);
        figures.push(stage(slotItem.applicationId, detail, figure, [x, hang + 36, 26]));
        break;
      }
      case "PREPARING": {
        figureY.push(hang + 40);
        const figure = focusGlow(hang + 40, 40) + pivot(x, hang, "forest-pendulum", chrysalis(x, hang + 40, 40, SHELL), -2.7);
        figures.push(stage(slotItem.applicationId, detail, figure, [x, hang + 40, 26]));
        break;
      }
      case "REJECTED": {
        figureY.push(hang + 38);
        const figure = `<g transform="rotate(14 ${fmt(x)} ${fmt(hang)})">${chrysalis(x, hang + 38, 34, SHELL_DRY)}</g>`;
        figures.push(stage(slotItem.applicationId, detail, figure, [x, hang + 40, 26]));
        break;
      }
      case "APPLIED": {
        const rank = rankOf("APPLIED") % 3;
        const y = 150 + rank * 30;
        figureY.push(y);
        const figure = focusGlow(y, 40) + flutteringButterfly(x, y, 0.85, BUTTERFLY_WING, { angle: -20 + rank * 14, spread: 0.55, delay: -index * 0.37 });
        figures.push(stage(slotItem.applicationId, detail, figure, [x, y, 26]));
        break;
      }
      case "INTERVIEW": {
        const rank = rankOf("INTERVIEW") % 2;
        const y = 230 + rank * 22;
        figureY.push(y);
        const figure = focusGlow(y, 44) + flutteringButterfly(x, y, 1.15, BUTTERFLY_BRIGHT, { angle: -8 + rank * 10, spread: 0.85, delay: -index * 0.41 });
        figures.push(stage(slotItem.applicationId, detail, figure, [x, y, 30]));
        break;
      }
      case "OFFER": {
        figureY.push(height - 250);
        const bells = pivot(x, height - 46, "forest-sway", foxglove(x, height - 46, 210, "#e889ae", "#c9578a", "#5f8f4d"), -0.8);
        const figure =
          `<circle class="forest-glow" cx="${fmt(x)}" cy="${height - 190}" r="110" fill="url(#${prefix}-glow)"/>` +
          bells +
          flutteringButterfly(x - 26, height - 242, 1.25, BUTTERFLY_BRIGHT, { angle: -28, spread: 1, resting: true, bob: false }) +
          twinkle(x + 40, height - 280, 7, "#fff7d8") +
          twinkle(x - 64, height - 236, 5, "#fff7d8", 0.7) +
          twinkle(x + 54, height - 200, 4, "#fff7d8", 1.4);
        figures.push(stage(slotItem.applicationId, detail, figure, [x - 10, height - 160, 60]));
        break;
      }
    }
  });

  if (model.sentSpan) {
    // the dotted path of light followed by the sent applications, flowing toward the last
    const stops: Point[] = [];
    for (let index = model.sentSpan.first; index <= model.sentSpan.last; index++) stops.push([slotX(index), figureY[index]]);
    if (stops.length > 1) {
      const path =
        `M${fmt(stops[0][0])} ${fmt(stops[0][1])}` +
        stops
          .slice(1)
          .map((point, offset) => {
            const previous = stops[offset];
            return ` Q${fmt((previous[0] + point[0]) / 2)} ${fmt(Math.min(previous[1], point[1]) - 26)} ${fmt(point[0])} ${fmt(point[1])}`;
          })
          .join("");
      parts.push(`<path class="forest-flow" d="${path}" fill="none" stroke="#fffaf0" stroke-width="2.4" stroke-dasharray="1 9" stroke-linecap="round" opacity=".9"/>`);
    }
    // Among the butterflies, a little right of the middle of their flight.
    const middle = Math.min((slotX(model.sentSpan.first) + slotX(model.sentSpan.last)) / 2 + 80, width - 100);
    parts.push(
      `<rect x="${fmt(middle - 83)}" y="140" width="166" height="28" rx="14" fill="#fffaf3" opacity=".9"/>`,
      `<text x="${fmt(middle)}" y="159" text-anchor="middle" fill="${ink}" font-size="14">${sentText(model.sentTotal)}</text>`,
    );
  }

  // small creatures, away from the figures; their feet in the moss
  parts.push(ladybug(lastX - 113, branchY(lastX - 113) - thickness(lastX - 113) - 7, 8, 75, [-1, 1]));
  [lastX - 31, lastX - 7].forEach((x, index) => parts.push(ant(x, mossTop(x) + 1.5, index ? 6 : 6.5, { facing: 1, reach: 26, pace: 11, delay: -index * 2.4 })));
  parts.push(bee(lastX - 52, height - 132, 10, -12));
  parts.push(dragonfly(Math.max(firstX + 100, lastX - 401), 330, 21, -62));
  parts.push(snail(Math.max(firstX + 60, lastX - 501), groundY(Math.max(firstX + 60, lastX - 501)) - 1, 13, 1));
  for (let index = 0; index < 9; index++) {
    parts.push(driftingFirefly(random.uniform(Math.max(60, firstX), width - 30), random.uniform(100, 330), random.uniform(0.8, 1.5), "#fff8dc", `${prefix}-fly`, -index * 1.3));
  }
  parts.push(...figures);

  return { width, height, body: parts.join(""), crop: { x: Math.max(0, firstX - 50), y: 40, width: width - Math.max(0, firstX - 50), height: 390 } };
}

// ======================================================================
// Le cercle de fées
// ======================================================================

const RING_LIGHT: Record<SceneStage, [number, string]> = {
  SAVED: [0, "#c7a3b6"],
  PREPARING: [0.25, "#e8a9c4"],
  REJECTED: [0, "#6d6460"],
  APPLIED: [0.55, "#f3a6c6"],
  INTERVIEW: [0.8, "#f8b6d0"],
  OFFER: [1, "#ffd9a8"],
};

/** Stem height, cap width and openness of each status's toadstool. */
const RING_SIZE: Record<SceneStage, [number, number, number]> = {
  SAVED: [14, 14, 0],
  PREPARING: [26, 22, 0.15],
  REJECTED: [22, 22, 0.9],
  APPLIED: [52, 36, 0.5],
  INTERVIEW: [82, 48, 0.72],
  OFFER: [118, 66, 0.95],
};

export const NIGHT_CUSHION: CushionColors = { shadow: "#1b362a", body: "#2b523f", light: "#386a50", dot: "#23473a", fleck: "#9fe0b4" };

/** The toadstool of a status in the ring, lit by its own light. */
export function ringToadstool(stageKey: SceneStage): ToadstoolColors {
  if (stageKey === "REJECTED") {
    return {
      cap: "#5e5653",
      capLight: "#7a716c",
      capDark: "#3e3836",
      cap2: "#5e5653",
      cap2Light: "#7a716c",
      cap2Dark: "#3e3836",
      gills: "#7a716c",
      gillsLine: "#615954",
      stem: "#7d746e",
      stemLight: "#958b84",
      stemShade: "#615954",
      wart: "#9a918b",
    };
  }
  const color = RING_LIGHT[stageKey][1];
  const dark = stageKey === "OFFER" ? "#c77a74" : "#8e4d6c";
  return {
    cap: color,
    capLight: stageKey === "OFFER" ? "#fff3dc" : "#fff1f6",
    capDark: dark,
    cap2: color,
    cap2Light: "#fff3dc",
    cap2Dark: dark,
    gills: "#fde8e0",
    gillsLine: "#e6c3b8",
    stem: "#f3e6db",
    stemLight: "#fffaf3",
    stemShade: "#cdbdb1",
    wart: "#fffaf3",
  };
}

export function drawRing(model: SceneModel, prefix: string, details: SceneDetails): SceneDrawing {
  const width = CANVAS;
  const height = 480;
  const random = createRandom(41);
  const cream = "#f6ede3";
  const centerX = width / 2;
  const centerY = 350;
  const radiusX = 440;
  const radiusY = 52;
  const slotCount = model.slots.length;
  // Eight figures span the whole front of the ring; fewer stay centred.
  const step = 156 / 7;
  const span = step * Math.max(0, slotCount - 1);
  const angleAt = (index: number) => ((90 + span / 2 - index * step) * Math.PI) / 180;
  const stages = Object.keys(RING_LIGHT) as SceneStage[];

  const parts = [
    "<defs>" +
      `<linearGradient id="${prefix}-sky" x2="0" y2="1"><stop offset="0" stop-color="#0c1d1a"/><stop offset=".55" stop-color="#173a32"/><stop offset="1" stop-color="#2a4a3e"/></linearGradient>` +
      `<linearGradient id="${prefix}-mist" x2="0" y2="1"><stop offset="0" stop-color="#f0a7c6" stop-opacity="0"/><stop offset="1" stop-color="#f0a7c6" stop-opacity=".28"/></linearGradient>` +
      glowGradient(`${prefix}-moon`, "#fff4df", 0.55) +
      glowGradient(`${prefix}-fly`, "#ffe9b5", 0.95) +
      glowGradient(`${prefix}-center`, "#f6b3cf", 0.4) +
      stages.map((stageKey) => glowGradient(`${prefix}-glow-${stageKey}`, RING_LIGHT[stageKey][1], 0.25 + RING_LIGHT[stageKey][0] * 0.75)).join("") +
      stages.map((stageKey) => toadstoolDefs(`${prefix}-${stageKey}`, ringToadstool(stageKey))).join("") +
      "</defs>",
    `<rect width="${width}" height="${height}" fill="url(#${prefix}-sky)"/>`,
    `<circle class="forest-glow" style="animation-duration:9s" cx="${centerX}" cy="-30" r="300" fill="url(#${prefix}-moon)"/>`,
    farTrees(random, width, height, "#1d3b33", dense(12), 0.9, 18, 38),
    `<rect y="250" width="${width}" height="230" fill="url(#${prefix}-mist)"/>`,
    farTrees(random, width, height, "#0d201c", dense(7), 1, 30, 56),
    `<ellipse cx="${centerX}" cy="${centerY + 30}" rx="1200" ry="130" fill="#1f3d33"/>`,
    `<ellipse cx="${centerX}" cy="${centerY - 30}" rx="300" ry="170" fill="url(#${prefix}-center)"/>`,
    `<ellipse class="forest-flow" style="animation-duration:3.2s" cx="${centerX}" cy="${centerY}" rx="${radiusX}" ry="${radiusY}" fill="none" stroke="#f6c4d8" stroke-opacity=".3" stroke-width="2" stroke-dasharray="2 8"/>`,
  ];

  if (model.sentSpan) {
    const detailsLine = [
      model.interviewTotal > 0 ? `${model.interviewTotal} entretien${model.interviewTotal > 1 ? "s" : ""}` : "",
      model.offerTotal > 0 ? `${model.offerTotal} offre${model.offerTotal > 1 ? "s" : ""}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    parts.push(
      `<text x="${centerX}" y="${centerY - 4}" text-anchor="middle" fill="${cream}" font-size="13">` +
        `<tspan x="${centerX}" font-size="17" font-weight="600">${model.sentTotal}</tspan> envoyée${model.sentTotal > 1 ? "s" : ""}` +
        (detailsLine ? `<tspan x="${centerX}" dy="18" fill-opacity=".85">${detailsLine}</tspan>` : "") +
        "</text>",
    );
  }

  let placed = 0;
  while (placed < dense(26)) {
    const fireflyX = random.uniform(30, width - 30);
    const fireflyY = random.uniform(40, 360);
    if (Math.abs(fireflyX - centerX) < 270 && fireflyY < 300) continue; // keep the title clear
    parts.push(driftingFirefly(fireflyX, fireflyY, random.uniform(0.8, 1.8), "#ffeab4", `${prefix}-fly`, -placed * 0.7));
    placed += 1;
  }

  // Set inside the loop below, which TypeScript does not follow.
  let offerTop = null as Point | null;
  model.slots.forEach((slotItem, index) => {
    const theta = angleAt(index);
    const x = centerX + radiusX * Math.cos(theta);
    const y = centerY + radiusY * Math.sin(theta) + 6;
    const depth = 0.78 + 0.32 * Math.sin(theta);
    const [strength] = RING_LIGHT[slotItem.stage];
    const [stem, capWidth, openness] = RING_SIZE[slotItem.stage];
    const colors = ringToadstool(slotItem.stage);
    const toadstools = `${prefix}-${slotItem.stage}`;
    const detail = detailOf(details, slotItem);
    let glow = "";
    if (strength > 0 || slotItem.focus) {
      // the lights travel around the ring, one toadstool after the other
      glow = `<circle class="forest-glow" style="animation-delay:${(index * 0.4).toFixed(1)}s" cx="${fmt(x)}" cy="${fmt(y - stem * depth)}" r="${fmt((capWidth + 40) * depth * (0.8 + Math.max(strength, 0.6)))}" fill="url(#${prefix}-glow-${slotItem.focus && strength < 0.55 ? "APPLIED" : slotItem.stage})"/>`;
    }
    let mushroom: string;
    if (slotItem.stage === "REJECTED") {
      mushroom = `<g transform="rotate(80)">${toadstool(random, toadstools, 0, 0, stem, capWidth, colors, { openness, warts: false, ring: false })}</g>`;
    } else {
      mushroom = pivot(
        0,
        0,
        "forest-breathe",
        toadstool(random, toadstools, 0, 0, stem, capWidth, colors, { openness, warts: slotItem.stage === "INTERVIEW" || slotItem.stage === "OFFER", ring: stem > 40 }),
        -index * 0.6,
      );
      if (slotItem.stage === "SAVED") mushroom = pivot(0, -6, "forest-await", mushroom);
    }
    const mound = cushionMound(random, 0, 0, capWidth * 1.5 + 16, 7, { colors: NIGHT_CUSHION });
    const figure = glow + `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(depth)})">${mushroom}${mound}</g>`;
    const top = y - (stem + capWidth * 0.4) * depth;
    parts.push(stage(slotItem.applicationId, detail, figure, [x, top + capWidth * 0.3 * depth, Math.max(24, capWidth * depth * 0.55)]));
    if (slotItem.stage === "OFFER" && !offerTop) offerTop = [x, top];
  });

  // One label per group, under its middle figure: the ring has no room for
  // a label under each toadstool.
  for (const group of model.groups) {
    const middle = (angleAt(group.first) + angleAt(group.last)) / 2;
    const x = centerX + radiusX * Math.cos(middle);
    const y = centerY + radiusY * Math.sin(middle) + 6;
    const depth = 0.78 + 0.32 * Math.sin(middle);
    parts.push(
      `<text x="${fmt(x)}" y="${fmt(y + 24 * depth)}" text-anchor="middle" fill="${cream}" fill-opacity="${group.stage === "REJECTED" ? 0.6 : 0.92}" font-size="12" font-weight="500">${escapeXml(group.label)}</text>`,
    );
  }

  if (offerTop) {
    const [offerX, offerY] = offerTop;
    parts.push(
      moth(offerX, offerY - 8, 52, 0.62, { wing: "#ffe7c4", wingDark: "#f6c7a6", edge: "#a35f4f", body: "#5e3b33" }, { duration: 7 }),
      moth(offerX, offerY - 4, 74, 0.5, { wing: "#f5b9d2", wingDark: "#e48fb3", edge: "#6a2f4c", body: "#2a1c22" }, { delay: -3, duration: 11, reverse: true }),
      twinkle(offerX + 50, offerY - 46, 7, "#fff1cf"),
      twinkle(offerX - 48, offerY - 30, 5, "#fff1cf", 0.7),
      twinkle(offerX + 30, offerY + 4, 4, "#fff1cf", 1.4),
    );
  }

  return { width, height, body: parts.join(""), crop: { x: centerX - 500, y: 180, width: 1000, height: 300 } };
}
