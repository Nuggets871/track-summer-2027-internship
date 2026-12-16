/**
 * The mountain at dawn: one roped party climbing toward a summit, one figure
 * per application, higher as the application goes further.
 *
 * - SAVED: a tent at the base camp;
 * - PREPARING: a packed rucksack with its ice axe;
 * - REJECTED: a cairn, which still marks the way for the next climb;
 * - APPLIED: a walker on the trail;
 * - INTERVIEW: a roped climber near the ridge;
 * - OFFER: the flag on the summit.
 *
 * The peak takes the pink of the first light (the alpenglow), the trail
 * signpost at the camp counts what was sent, and a marmot keeps watch. Like
 * the forest scenes, every figure is a link to its application.
 */
import { createRandom, escapeXml, fmt, glowGradient, type Random } from "@/lib/scenes/svg-kit";
import { stage, type StageDetail } from "@/lib/scenes/creatures";
import { groupLabel, type SceneModel, type SceneSlot, type SceneStage } from "@/lib/scenes/pipeline";
import type { SceneDrawing } from "@/lib/scenes/types";

export type MountainDetails = Record<string, StageDetail>;

const WIDTH = 2400;
const HEIGHT = 430;
/** The meadow line under the camp, and the summit. */
const BASE_Y = 386;
const SUMMIT: [number, number] = [2236, 104];
const STEP = 84;
/** The figures are drawn at this scale around their feet. */
const FIGURE_SCALE = 1.3;

/** How high each status climbs, from the camp (0) to the summit (1). */
const ALTITUDE: Record<SceneStage, number> = {
  SAVED: 0,
  PREPARING: 0.03,
  REJECTED: 0.2,
  APPLIED: 0.38,
  INTERVIEW: 0.64,
  OFFER: 1,
};

const COLORS = {
  ink: "#1d2a38",
  skyTop: "#d6e4ee",
  skyMiddle: "#f3dccd",
  skyLow: "#fbe9dc",
  far: "#c3d3e2",
  middle: "#a3b9cf",
  near: "#7f9ab5",
  snowShade: "#dde7f0",
  snowLit: "#fff4ec",
  rockShade: "#5e7189",
  rockLit: "#c79a8f",
  glow: "#f6b5a4",
  meadow: "#a9c58d",
  meadowLight: "#c4d9a8",
  meadowDark: "#86a56f",
  pine: "#3a5a49",
  pineDark: "#2c4739",
  trail: "#fdf6ee",
  tent: "#e0703a",
  tentShade: "#b9532a",
  jacket: "#c9452d",
  jacketRoped: "#e3a93a",
  pack: "#3c6a8e",
  skin: "#f0c7a6",
  stone: "#a7a39d",
  stoneDark: "#7e7a75",
  flag: "#d85f2a",
  sign: "#f2c230",
  signInk: "#2a2418",
};


function detailOf(details: MountainDetails, slot: SceneSlot): StageDetail {
  return details[slot.applicationId] ?? { company: "Candidature", status: groupLabel(slot.stage, 1), note: "" };
}

/** A range of peaks across the whole canvas, as one closed path. */
function range(random: Random, baseY: number, top: number, color: string, peaks: number, snow?: { color: string; depth: number }): string {
  const points: [number, number][] = [[0, baseY]];
  const width = WIDTH / peaks;
  for (let index = 0; index < peaks; index++) {
    const peakX = index * width + random.uniform(0.3, 0.7) * width;
    const peakY = top + random.uniform(0, 34);
    points.push([peakX, peakY], [(index + 1) * width + random.uniform(-20, 20), peakY + random.uniform(40, 80)]);
  }
  points.push([WIDTH, baseY], [WIDTH, HEIGHT], [0, HEIGHT]);
  let markup = `<path d="M${points.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join("L")}Z" fill="${color}"/>`;
  if (snow) {
    for (let index = 1; index < points.length - 3; index += 2) {
      const [peakX, peakY] = points[index];
      const depth = snow.depth;
      markup += `<path d="M${fmt(peakX)} ${fmt(peakY)}L${fmt(peakX + depth * 0.9)} ${fmt(peakY + depth)}L${fmt(peakX + depth * 0.3)} ${fmt(peakY + depth * 0.8)}L${fmt(peakX - depth * 0.2)} ${fmt(peakY + depth * 1.1)}L${fmt(peakX - depth * 0.8)} ${fmt(peakY + depth * 0.9)}Z" fill="${snow.color}"/>`;
    }
  }
  return markup;
}

/** A pine, drawn from its foot. */
function pine(x: number, y: number, height: number, color: string, shade: string): string {
  const half = height * 0.24;
  return (
    `<path d="M${fmt(x)} ${fmt(y - height)}L${fmt(x + half)} ${fmt(y - height * 0.08)}H${fmt(x - half)}Z" fill="${color}"/>` +
    `<path d="M${fmt(x)} ${fmt(y - height)}L${fmt(x + half)} ${fmt(y - height * 0.08)}H${fmt(x)}Z" fill="${shade}"/>` +
    `<rect x="${fmt(x - 1.5)}" y="${fmt(y - height * 0.1)}" width="3" height="${fmt(height * 0.1)}" fill="${shade}"/>`
  );
}

function edelweiss(x: number, y: number, size = 4): string {
  const petals = [0, 60, 120, 180, 240, 300]
    .map((angle) => `<ellipse cx="${fmt(x)}" cy="${fmt(y - size)}" rx="${fmt(size * 0.42)}" ry="${fmt(size)}" fill="#fbfaf4" transform="rotate(${angle} ${fmt(x)} ${fmt(y)})"/>`)
    .join("");
  return `${petals}<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(size * 0.45)}" fill="#e8d36a"/>`;
}

function tent(x: number, y: number): string {
  return (
    `<path d="M${fmt(x - 30)} ${fmt(y)}L${fmt(x - 2)} ${fmt(y - 34)}L${fmt(x + 30)} ${fmt(y)}Z" fill="${COLORS.tent}"/>` +
    `<path d="M${fmt(x - 2)} ${fmt(y - 34)}L${fmt(x + 30)} ${fmt(y)}H${fmt(x + 8)}Z" fill="${COLORS.tentShade}"/>` +
    `<path d="M${fmt(x - 9)} ${fmt(y)}L${fmt(x - 2)} ${fmt(y - 17)}L${fmt(x + 5)} ${fmt(y)}Z" fill="#5a2b18"/>` +
    `<path d="M${fmt(x - 30)} ${fmt(y)}L${fmt(x - 40)} ${fmt(y + 2)}M${fmt(x + 30)} ${fmt(y)}L${fmt(x + 40)} ${fmt(y + 2)}" stroke="#6b5a4c" stroke-width="1"/>`
  );
}

function rucksack(x: number, y: number): string {
  return (
    // the ice axe leaning on it
    `<path d="M${fmt(x + 16)} ${fmt(y)}L${fmt(x + 6)} ${fmt(y - 40)}" stroke="#6d5440" stroke-width="2.4" stroke-linecap="round"/>` +
    `<path d="M${fmt(x + 0)} ${fmt(y - 41)}Q${fmt(x + 6)} ${fmt(y - 44)} ${fmt(x + 13)} ${fmt(y - 39)}" stroke="#4b5560" stroke-width="2.6" fill="none" stroke-linecap="round"/>` +
    `<rect x="${fmt(x - 12)}" y="${fmt(y - 30)}" width="22" height="30" rx="7" fill="${COLORS.pack}"/>` +
    `<rect x="${fmt(x - 9)}" y="${fmt(y - 14)}" width="16" height="10" rx="3" fill="#2f5675"/>` +
    // the rolled mat on top
    `<rect x="${fmt(x - 14)}" y="${fmt(y - 38)}" width="26" height="9" rx="4.5" fill="#e3a93a"/>` +
    `<path d="M${fmt(x - 6)} ${fmt(y - 38)}V${fmt(y - 29)}M${fmt(x + 4)} ${fmt(y - 38)}V${fmt(y - 29)}" stroke="#b8862a" stroke-width="1"/>`
  );
}

function cairn(x: number, y: number): string {
  const stones: [number, number, number, number][] = [
    [0, -5, 15, 6],
    [1, -15, 11, 5],
    [-1, -24, 8, 4.5],
    [0.5, -31, 5, 3.5],
  ];
  return stones
    .map(
      ([offsetX, offsetY, radiusX, radiusY]) =>
        `<ellipse cx="${fmt(x + offsetX)}" cy="${fmt(y + offsetY)}" rx="${radiusX}" ry="${radiusY}" fill="${COLORS.stone}"/>` +
        `<path d="M${fmt(x + offsetX - radiusX * 0.7)} ${fmt(y + offsetY + radiusY * 0.45)}Q${fmt(x + offsetX)} ${fmt(y + offsetY + radiusY * 1.05)} ${fmt(x + offsetX + radiusX * 0.8)} ${fmt(y + offsetY + radiusY * 0.35)}" stroke="${COLORS.stoneDark}" stroke-width="1.4" fill="none"/>`,
    )
    .join("");
}

/** A climber walking up to the right, feet at (x, y). */
function climber(x: number, y: number, jacket: string, { raised = false, axe = false } = {}): string {
  const arm = raised
    ? `<path d="M${fmt(x - 1)} ${fmt(y - 22)}L${fmt(x - 7)} ${fmt(y - 34)}M${fmt(x + 2)} ${fmt(y - 22)}L${fmt(x + 8)} ${fmt(y - 34)}" stroke="${jacket}" stroke-width="3.2" stroke-linecap="round"/>`
    : `<path d="M${fmt(x + 1)} ${fmt(y - 21)}L${fmt(x + 8)} ${fmt(y - 13)}" stroke="${jacket}" stroke-width="3.2" stroke-linecap="round"/>`;
  const tool = axe
    ? `<path d="M${fmt(x + 8)} ${fmt(y - 13)}L${fmt(x + 13)} ${fmt(y - 31)}M${fmt(x + 9)} ${fmt(y - 32)}Q${fmt(x + 13)} ${fmt(y - 35)} ${fmt(x + 18)} ${fmt(y - 31)}" stroke="#4b5560" stroke-width="2" fill="none" stroke-linecap="round"/>`
    : raised
      ? ""
      : `<path d="M${fmt(x + 8)} ${fmt(y - 13)}L${fmt(x + 12)} ${fmt(y + 1)}" stroke="#6d5440" stroke-width="1.6" stroke-linecap="round"/>`;
  return (
    // legs, one forward on the slope
    `<path d="M${fmt(x)} ${fmt(y - 12)}L${fmt(x - 5)} ${fmt(y)}M${fmt(x)} ${fmt(y - 12)}L${fmt(x + 6)} ${fmt(y - 3)}" stroke="#34404c" stroke-width="3.4" stroke-linecap="round"/>` +
    // the rucksack behind
    `<rect x="${fmt(x - 9)}" y="${fmt(y - 27)}" width="8" height="13" rx="3" fill="${COLORS.pack}"/>` +
    `<path d="M${fmt(x)} ${fmt(y - 26)}L${fmt(x + 1)} ${fmt(y - 12)}" stroke="${jacket}" stroke-width="7" stroke-linecap="round"/>` +
    arm +
    tool +
    `<circle cx="${fmt(x + 1.5)}" cy="${fmt(y - 31)}" r="4.2" fill="${COLORS.skin}"/>` +
    `<path d="M${fmt(x - 2.8)} ${fmt(y - 32)}Q${fmt(x + 1.5)} ${fmt(y - 38.5)} ${fmt(x + 5.8)} ${fmt(y - 32)}Z" fill="#2f5675"/>`
  );
}

function flag(x: number, y: number): string {
  return (
    `<path d="M${fmt(x)} ${fmt(y)}V${fmt(y - 52)}" stroke="#5a4637" stroke-width="2.6" stroke-linecap="round"/>` +
    `<g class="alpine-flag" style="transform-origin:${fmt(x)}px ${fmt(y - 50)}px">` +
    `<path d="M${fmt(x + 1)} ${fmt(y - 51)}Q${fmt(x + 18)} ${fmt(y - 47)} ${fmt(x + 34)} ${fmt(y - 41)}Q${fmt(x + 18)} ${fmt(y - 36)} ${fmt(x + 1)} ${fmt(y - 32)}Z" fill="${COLORS.flag}"/>` +
    `<path d="M${fmt(x + 1)} ${fmt(y - 41.5)}Q${fmt(x + 16)} ${fmt(y - 40)} ${fmt(x + 34)} ${fmt(y - 41)}" stroke="#f6c9a8" stroke-width="1.2" fill="none" opacity=".7"/></g>`
  );
}

/** The marmot on its rock, upright, keeping watch over the camp. */
function marmot(x: number, y: number): string {
  return (
    `<ellipse cx="${fmt(x)}" cy="${fmt(y + 2)}" rx="16" ry="6" fill="${COLORS.stone}"/>` +
    `<g class="alpine-watch" style="transform-origin:${fmt(x)}px ${fmt(y)}px">` +
    `<path d="M${fmt(x - 6)} ${fmt(y - 1)}Q${fmt(x - 8)} ${fmt(y - 16)} ${fmt(x - 2)} ${fmt(y - 21)}Q${fmt(x + 5)} ${fmt(y - 21)} ${fmt(x + 6)} ${fmt(y - 12)}Q${fmt(x + 7)} ${fmt(y - 3)} ${fmt(x + 4)} ${fmt(y - 1)}Z" fill="#9b7a58"/>` +
    `<path d="M${fmt(x - 2)} ${fmt(y - 11)}Q${fmt(x + 1)} ${fmt(y - 5)} ${fmt(x + 3)} ${fmt(y - 2)}" stroke="#c9ab86" stroke-width="3" fill="none" stroke-linecap="round"/>` +
    `<circle cx="${fmt(x + 1)}" cy="${fmt(y - 25)}" r="5.2" fill="#9b7a58"/>` +
    `<circle cx="${fmt(x + 3.5)}" cy="${fmt(y - 26)}" r="1" fill="#2a1f17"/>` +
    `<circle cx="${fmt(x + 5.8)}" cy="${fmt(y - 23.6)}" r="1.1" fill="#3a2a20"/>` +
    `<circle cx="${fmt(x - 2.4)}" cy="${fmt(y - 29.5)}" r="1.6" fill="#7c5f44"/></g>`
  );
}

/** A chough gliding: two bent wings and a yellow beak. */
function chough(x: number, y: number, size: number, delay: number): string {
  return (
    `<g class="alpine-glide" style="animation-delay:${fmt(delay)}s">` +
    `<path d="M${fmt(x - size)} ${fmt(y - size * 0.15)}Q${fmt(x - size * 0.45)} ${fmt(y - size * 0.55)} ${fmt(x)} ${fmt(y)}Q${fmt(x + size * 0.45)} ${fmt(y - size * 0.55)} ${fmt(x + size)} ${fmt(y - size * 0.15)}" stroke="#20262c" stroke-width="${fmt(size * 0.2)}" fill="none" stroke-linecap="round"/>` +
    `<circle cx="${fmt(x + size * 0.12)}" cy="${fmt(y + size * 0.05)}" r="${fmt(size * 0.09)}" fill="#e8c23a"/></g>`
  );
}

/** The yellow trail signpost at the camp: the summit, and what was sent. */
function signpost(x: number, y: number, sentTotal: number): string {
  const board = (top: number, text: string, width: number) =>
    `<path d="M${fmt(x + 2)} ${fmt(top)}H${fmt(x + width)}L${fmt(x + width + 10)} ${fmt(top + 9)}L${fmt(x + width)} ${fmt(top + 18)}H${fmt(x + 2)}Z" fill="${COLORS.sign}"/>` +
    `<text x="${fmt(x + 9)}" y="${fmt(top + 13.2)}" fill="${COLORS.signInk}" font-size="11.5" font-weight="700">${text}</text>`;
  const sent = sentTotal > 0 ? board(y - 50, `<tspan>${sentTotal}</tspan> envoyée${sentTotal > 1 ? "s" : ""}`, sentTotal > 9 ? 84 : 78) : "";
  return `<path d="M${fmt(x)} ${fmt(y)}V${fmt(y - 78)}" stroke="#6b5a4c" stroke-width="3" stroke-linecap="round"/>` + board(y - 76, escapeXml("Sommet"), 62) + sent;
}

/** Draws a figure larger, around its feet. */
function grow(x: number, y: number, markup: string): string {
  return `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${FIGURE_SCALE}) translate(${fmt(-x)} ${fmt(-y)})">${markup}</g>`;
}

function groupLabels(model: SceneModel, slotX: (index: number) => number, y: number): string {
  return model.groups
    .map((group, groupIndex) => {
      const center = (slotX(group.first) + slotX(group.last)) / 2;
      let markup = `<text x="${fmt(center)}" y="${fmt(y)}" text-anchor="middle" fill="${COLORS.ink}" font-size="12" font-weight="500">${escapeXml(group.label)}</text>`;
      if (groupIndex < model.groups.length - 1) {
        const separator = (slotX(group.last) + slotX(group.last + 1)) / 2;
        markup += `<path d="M${fmt(separator)} ${fmt(y - 13)}V${fmt(y + 5)}" stroke="${COLORS.ink}" stroke-opacity=".3"/>`;
      }
      return markup;
    })
    .join("");
}

export function drawMountain(model: SceneModel, prefix: string, details: MountainDetails): SceneDrawing {
  const random = createRandom(23);
  const hasOffer = model.slots.some((slot) => slot.stage === "OFFER");
  const slotCount = Math.max(model.slots.length, 3);
  const right = hasOffer ? SUMMIT[0] : SUMMIT[0] - STEP * 1.3;
  const slotX = (index: number) => right - (slotCount - 1 - index) * STEP;
  const left = slotX(0);

  // Each figure climbs to its status, a little higher within its group.
  const altitudes = model.slots.map((slot, index) => {
    const group = model.groups.find((candidate) => index >= candidate.first && index <= candidate.last);
    const within = group && group.last > group.first ? (index - group.first) / (group.last - group.first + 1) : 0;
    const next = slot.stage === "OFFER" ? 0 : Math.min(0.14, (1 - ALTITUDE[slot.stage]) * 0.3);
    return slot.stage === "OFFER" && index > 0 && model.slots[index - 1].stage === "OFFER" ? 0.9 : ALTITUDE[slot.stage] + within * next;
  });
  const footY = (index: number) => {
    const altitude = altitudes[index] ?? 0;
    return altitude >= 1 ? SUMMIT[1] + 8 : BASE_Y - altitude * (BASE_Y - SUMMIT[1] - 30);
  };

  // The massif: its left flank passes under every figure, down to the meadow.
  const flankLeft = Math.min(left - 240, SUMMIT[0] - 760);
  const peak = `${SUMMIT[0]} ${SUMMIT[1] - 8}`;
  const parts = [
    "<defs>" +
      `<linearGradient id="${prefix}-sky" x2="0" y2="1"><stop offset="0" stop-color="${COLORS.skyTop}"/><stop offset=".6" stop-color="${COLORS.skyMiddle}"/><stop offset="1" stop-color="${COLORS.skyLow}"/></linearGradient>` +
      `<linearGradient id="${prefix}-mist" x2="0" y2="1"><stop offset="0" stop-color="${COLORS.skyLow}" stop-opacity="0"/><stop offset="1" stop-color="${COLORS.skyLow}" stop-opacity=".9"/></linearGradient>` +
      `<linearGradient id="${prefix}-alpenglow" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${COLORS.glow}" stop-opacity=".85"/><stop offset="1" stop-color="${COLORS.glow}" stop-opacity="0"/></linearGradient>` +
      glowGradient(`${prefix}-sun`, "#ffd7a3", 0.9) +
      glowGradient(`${prefix}-focus`, "#ffd9c4", 0.85) +
      "</defs>",
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#${prefix}-sky)"/>`,
    // the sun rising behind the shoulder of the massif
    `<circle class="scene-pulse" cx="${SUMMIT[0] + 110}" cy="${SUMMIT[1] + 40}" r="200" fill="url(#${prefix}-sun)"/>`,
    `<circle cx="${SUMMIT[0] + 112}" cy="${SUMMIT[1] + 46}" r="26" fill="#ffe7c2"/>`,
    range(random, 250, 118, COLORS.far, 14, { color: "#eef3f8", depth: 18 }),
    `<g class="scene-cloud"><ellipse cx="${fmt(WIDTH * 0.3)}" cy="214" rx="260" ry="16" fill="#fff8f2" opacity=".55"/><ellipse cx="${fmt(WIDTH * 0.62)}" cy="196" rx="200" ry="12" fill="#fff8f2" opacity=".5"/></g>`,
    range(random, 300, 170, COLORS.middle, 11, { color: COLORS.snowShade, depth: 16 }),
    `<rect y="230" width="${WIDTH}" height="200" fill="url(#${prefix}-mist)"/>`,
    // the massif: shaded right face, lit left face pink with the first light
    `<path d="M${fmt(flankLeft)} ${BASE_Y + 14}L${fmt(SUMMIT[0] - 300)} ${fmt(SUMMIT[1] + 150)}L${fmt(SUMMIT[0] - 120)} ${fmt(SUMMIT[1] + 70)}L${peak}L${SUMMIT[0] + 150} ${SUMMIT[1] + 120}L${WIDTH} ${SUMMIT[1] + 190}V${HEIGHT}H${fmt(flankLeft)}Z" fill="${COLORS.rockShade}"/>`,
    `<path d="M${fmt(flankLeft)} ${BASE_Y + 14}L${fmt(SUMMIT[0] - 300)} ${fmt(SUMMIT[1] + 150)}L${fmt(SUMMIT[0] - 120)} ${fmt(SUMMIT[1] + 70)}L${peak}L${SUMMIT[0] + 40} ${SUMMIT[1] + 150}L${SUMMIT[0] - 60} ${SUMMIT[1] + 260}L${fmt(SUMMIT[0] - 300)} ${HEIGHT}H${fmt(flankLeft)}Z" fill="${COLORS.rockLit}"/>`,
    // snow on the upper slopes, then the alpenglow over the lit face
    `<path d="M${fmt(SUMMIT[0] - 170)} ${fmt(SUMMIT[1] + 92)}L${fmt(SUMMIT[0] - 120)} ${fmt(SUMMIT[1] + 70)}L${peak}L${SUMMIT[0] + 96} ${SUMMIT[1] + 92}L${SUMMIT[0] + 62} ${SUMMIT[1] + 86}L${SUMMIT[0] + 40} ${SUMMIT[1] + 104}L${SUMMIT[0] + 10} ${SUMMIT[1] + 82}L${SUMMIT[0] - 30} ${SUMMIT[1] + 110}L${SUMMIT[0] - 70} ${SUMMIT[1] + 88}L${SUMMIT[0] - 120} ${SUMMIT[1] + 108}Z" fill="${COLORS.snowLit}"/>`,
    `<path d="M${peak}L${SUMMIT[0] + 96} ${SUMMIT[1] + 92}L${SUMMIT[0] + 62} ${SUMMIT[1] + 86}L${SUMMIT[0] + 40} ${SUMMIT[1] + 104}L${SUMMIT[0] + 22} ${SUMMIT[1] + 60}Z" fill="${COLORS.snowShade}"/>`,
    `<path class="scene-pulse" d="M${fmt(flankLeft + 160)} ${BASE_Y - 40}L${fmt(SUMMIT[0] - 300)} ${fmt(SUMMIT[1] + 150)}L${fmt(SUMMIT[0] - 120)} ${fmt(SUMMIT[1] + 70)}L${peak}L${SUMMIT[0] + 30} ${SUMMIT[1] + 140}L${fmt(SUMMIT[0] - 200)} ${HEIGHT - 60}Z" fill="url(#${prefix}-alpenglow)"/>`,
  ];

  // a few strata lines in the rock
  for (let line = 0; line < 6; line++) {
    const y = SUMMIT[1] + 140 + line * 32;
    parts.push(`<path d="M${fmt(SUMMIT[0] - 260 + line * 22)} ${y}q60 -10 130 -4t140 -8" stroke="#8e6f6a" stroke-width="1.2" fill="none" opacity=".35"/>`);
  }

  // rock outcrops on the lit face, kept clear of the figures and the trail
  const figurePoints = model.slots.map((_, index) => [slotX(index), footY(index)] as const);
  for (let rock = 0, tries = 0; rock < 16 && tries < 200; tries++) {
    const x = random.uniform(SUMMIT[0] - 330, SUMMIT[0] - 30);
    const y = random.uniform(SUMMIT[1] + 150, BASE_Y - 20);
    const faceLeft = SUMMIT[0] - 120 - ((y - SUMMIT[1] - 70) / (BASE_Y - SUMMIT[1])) * (SUMMIT[0] - 120 - flankLeft);
    if (x < faceLeft + 30 || figurePoints.some(([pointX, pointY]) => Math.hypot(pointX - x, pointY - 20 - y) < 56)) continue;
    const size = random.uniform(8, 18);
    parts.push(
      `<path d="M${fmt(x - size)} ${fmt(y)}L${fmt(x - size * 0.3)} ${fmt(y - size * 0.9)}L${fmt(x + size * 0.4)} ${fmt(y - size * 0.6)}L${fmt(x + size)} ${fmt(y)}Z" fill="#a8786f" opacity=".55"/>` +
        `<path d="M${fmt(x - size * 0.3)} ${fmt(y - size * 0.9)}L${fmt(x + size * 0.4)} ${fmt(y - size * 0.6)}L${fmt(x + size)} ${fmt(y)}L${fmt(x)} ${fmt(y)}Z" fill="#8a625c" opacity=".45"/>`,
    );
    rock += 1;
  }

  // the meadow and its pines, in front of the foot of the massif
  parts.push(
    `<path d="M0 ${BASE_Y - 30}C${fmt(WIDTH * 0.25)} ${BASE_Y - 54} ${fmt(WIDTH * 0.45)} ${BASE_Y - 10} ${fmt(left - 160)} ${BASE_Y - 8}C${fmt(left)} ${BASE_Y - 6} ${fmt(left + 220)} ${BASE_Y + 2} ${WIDTH} ${BASE_Y + 12}V${HEIGHT}H0Z" fill="${COLORS.meadow}"/>`,
    `<path d="M0 ${BASE_Y + 6}C${fmt(WIDTH * 0.3)} ${BASE_Y - 6} ${fmt(WIDTH * 0.6)} ${BASE_Y + 20} ${WIDTH} ${BASE_Y + 22}V${HEIGHT}H0Z" fill="${COLORS.meadowLight}"/>`,
  );
  for (let tree = 0; tree < 46; tree++) {
    const x = random.uniform(20, Math.max(60, left - 260));
    const foot = BASE_Y - 22 - 18 * Math.sin((x / WIDTH) * Math.PI) + random.uniform(-6, 6);
    parts.push(pine(x, foot, random.uniform(26, 58), tree % 3 === 0 ? COLORS.pineDark : COLORS.pine, COLORS.pineDark));
  }
  for (let flower = 0; flower < 18; flower++) parts.push(edelweiss(random.uniform(left - 340, WIDTH - 20), random.uniform(BASE_Y + 14, HEIGHT - 26), random.uniform(2.6, 3.8)));

  // the trail, from the camp up the lit face, through every figure
  if (model.slots.length > 0) {
    const points: [number, number][] = model.slots.map((_, index) => [slotX(index), footY(index)]);
    if (!hasOffer) points.push([SUMMIT[0], SUMMIT[1]]);
    let trail = `M${fmt(points[0][0] - 60)} ${fmt(points[0][1] + 4)}`;
    points.forEach(([x, y], index) => {
      if (index === 0) {
        trail += `L${fmt(x)} ${fmt(y)}`;
        return;
      }
      const [previousX, previousY] = points[index - 1];
      // a switchback between two figures far apart in height
      const middleY = (previousY + y) / 2;
      const swing = Math.min(28, Math.abs(previousY - y) * 0.4);
      trail += `C${fmt(previousX + swing * 1.6)} ${fmt(previousY - 4)} ${fmt(x - swing * 1.6)} ${fmt(middleY + swing * 0.2)} ${fmt(x)} ${fmt(y)}`;
    });
    parts.push(`<path d="${trail}" stroke="${COLORS.trail}" stroke-width="2.4" stroke-dasharray="1 7" stroke-linecap="round" fill="none" opacity=".95"/>`);
  }

  parts.push(signpost(left - 150, BASE_Y + 2, model.sentTotal));
  parts.push(marmot(left - 240, BASE_Y + 4));
  parts.push(chough(SUMMIT[0] - 220, SUMMIT[1] + 10, 11, 0), chough(SUMMIT[0] - 170, SUMMIT[1] - 18, 8, -3.4));
  parts.push(groupLabels(model, slotX, HEIGHT - 12));

  // The roped climbers share one rope.
  const roped = model.slots.map((slot, index) => (slot.stage === "INTERVIEW" ? index : -1)).filter((index) => index >= 0);
  if (roped.length > 1) {
    const rope = roped.map((index, order) => `${order === 0 ? "M" : "L"}${fmt(slotX(index) + 2)} ${fmt(footY(index) - 17)}`).join("");
    parts.push(`<path d="${rope}" stroke="#d24a3a" stroke-width="1.3" fill="none" stroke-dasharray="0" opacity=".9"/>`);
  }

  model.slots.forEach((slot, index) => {
    const x = slotX(index);
    const y = footY(index);
    const detail = detailOf(details, slot);
    const glow = (cy: number, radius: number) => (slot.focus ? `<circle class="forest-glow" cx="${fmt(x)}" cy="${fmt(cy)}" r="${radius}" fill="url(#${prefix}-focus)"/>` : "");
    const shadow = `<ellipse cx="${fmt(x + 2)}" cy="${fmt(y + 1)}" rx="18" ry="3.5" fill="#1d2a38" opacity=".18"/>`;
    // Figures are drawn at their natural size, then grown around their feet:
    // the hit zone follows the grown figure.
    const add = (figure: string, hit: [number, number, number]) => {
      const grown: [number, number, number] = [x + (hit[0] - x) * FIGURE_SCALE, y + (hit[1] - y) * FIGURE_SCALE, hit[2] * FIGURE_SCALE];
      parts.push(stage(slot.applicationId, detail, shadow + grow(x, y, figure), grown));
    };
    switch (slot.stage) {
      case "SAVED":
        add(glow(y - 16, 42) + tent(x, y), [x, y - 16, 28]);
        break;
      case "PREPARING":
        add(glow(y - 20, 42) + rucksack(x, y), [x, y - 20, 24]);
        break;
      case "REJECTED":
        add(cairn(x, y), [x, y - 16, 22]);
        break;
      case "APPLIED":
        add(glow(y - 20, 44) + `<g class="alpine-step" style="animation-delay:${fmt(-index * 0.7)}s">${climber(x, y, COLORS.jacket)}</g>`, [x + 2, y - 18, 24]);
        break;
      case "INTERVIEW":
        add(glow(y - 20, 46) + `<g class="alpine-step" style="animation-delay:${fmt(-index * 0.7)}s">${climber(x, y, COLORS.jacketRoped, { axe: true })}</g>`, [x + 3, y - 18, 24]);
        break;
      case "OFFER": {
        const top = altitudes[index] >= 1;
        const figure = top
          ? `<circle class="forest-glow" cx="${fmt(x)}" cy="${fmt(y - 30)}" r="90" fill="url(#${prefix}-sun)"/>` + flag(x + 14, y + 2) + climber(x - 6, y, COLORS.jacket, { raised: true })
          : flag(x + 4, y + 2);
        add(figure, [x + 8, y - 26, 30]);
        break;
      }
    }
  });

  const cropX = Math.max(0, left - 280);
  return { width: WIDTH, height: HEIGHT, body: parts.join(""), crop: { x: cropX, y: 20, width: WIDTH - cropX, height: HEIGHT - 20 } };
}
