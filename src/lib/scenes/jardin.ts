/**
 * The garden: a planter on the right of the hero, one plant per application.
 *
 * The plant grows with the status: a seed for a saved offer, a sprout while it
 * is prepared, a leafy stem once sent, a bud for an interview, a flower for an
 * offer, and a wilted plant for a refusal. The colours come from the palette
 * of the account, and the sky turns to dusk in the dark mode.
 */
import { cloud, escapeXml, fmt, hills, lch, skyPalette, skyRect, sun } from "@/lib/scenes/svg-kit";
import type { SceneModel, SceneStage } from "@/lib/scenes/pipeline";
import type { SceneDrawing } from "@/lib/scenes/types";

const WIDTH = 1376;
const HEIGHT = 460;
const SOIL_Y = 372;
const PLANTER_RIGHT = 1336;
const SLOT = 102.5;

type GardenColors = ReturnType<typeof gardenColors>;

function gardenColors(hue: number) {
  return {
    leaf: lch(0.62, 0.11, 150),
    leafLight: lch(0.74, 0.11, 140),
    leafDark: lch(0.48, 0.09, 155),
    stem: lch(0.52, 0.08, 150),
    wilt: lch(0.66, 0.04, 70),
    wiltDark: lch(0.55, 0.04, 60),
    bud: lch(0.62, 0.17, hue),
    budLight: lch(0.78, 0.11, hue),
    petal: lch(0.8, 0.11, hue),
    petalDark: lch(0.66, 0.17, hue),
    heart: lch(0.85, 0.14, 85),
    potTop: lch(0.58, 0.12, hue + 18),
    potFace: lch(0.44, 0.11, hue + 14),
    potShade: lch(0.38, 0.1, hue + 12),
    soil: lch(0.33, 0.04, 40),
    seedShell: lch(0.7, 0.07, 70),
    seedHole: lch(0.4, 0.05, 45),
  };
}

function leaf(colors: GardenColors, x: number, y: number, angle: number, length = 26, width = 11, light = false, color?: string): string {
  const fill = color ?? (light ? colors.leafLight : colors.leaf);
  const vein = color ? colors.wiltDark : colors.leafDark;
  return (
    `<g transform="translate(${fmt(x)},${fmt(y)}) rotate(${angle})">` +
    `<path d="M0 0C${fmt(length * 0.3)} ${fmt(-width)} ${fmt(length * 0.8)} ${fmt(-width * 0.8)} ${length} 0` +
    `C${fmt(length * 0.75)} ${fmt(width * 0.7)} ${fmt(length * 0.3)} ${fmt(width * 0.8)} 0 0Z" fill="${fill}"/>` +
    `<path d="M2 0L${length - 4} 0" stroke="${vein}" stroke-width="1" opacity=".55"/></g>`
  );
}

function stem(colors: GardenColors, x: number, top: number, sway = 6): string {
  return (
    `<path d="M${x} ${SOIL_Y}C${x + sway} ${Math.round(SOIL_Y - (SOIL_Y - top) * 0.4)} ${x - sway} ${Math.round(SOIL_Y - (SOIL_Y - top) * 0.7)} ${x} ${top}" ` +
    `fill="none" stroke="${colors.stem}" stroke-width="3.2" stroke-linecap="round"/>`
  );
}

function seed(colors: GardenColors, x: number): string {
  return (
    `<ellipse cx="${x}" cy="${SOIL_Y + 1}" rx="16" ry="5" fill="${colors.seedHole}"/>` +
    `<ellipse cx="${x + 2}" cy="${SOIL_Y - 3}" rx="6" ry="4.5" fill="${colors.seedShell}" transform="rotate(-20 ${x + 2} ${SOIL_Y - 3})"/>`
  );
}

function sprout(colors: GardenColors, x: number): string {
  const top = SOIL_Y - 34;
  return stem(colors, x, top, 3) + leaf(colors, x, top + 2, -150, 18, 8, true) + leaf(colors, x, top + 2, -30, 18, 8);
}

function leafy(colors: GardenColors, x: number, height: number, flip = false): string {
  const top = SOIL_Y - height;
  const parts = [stem(colors, x, top, flip ? -6 : 6)];
  let step = 0;
  for (let y = SOIL_Y - 24; y > top + 8; y -= 22) {
    const side = (step % 2 === 0) === flip;
    parts.push(leaf(colors, x, y, side ? -150 : -30, 28, 11, step % 3 === 1));
    step += 1;
  }
  parts.push(leaf(colors, x, top + 3, -110, 20, 8, true), leaf(colors, x, top + 3, -70, 20, 8));
  return parts.join("");
}

function bud(colors: GardenColors, x: number, height: number): string {
  const top = SOIL_Y - height;
  return (
    leafy(colors, x, height - 10) +
    `<path d="M${x} ${top + 6}C${x - 13} ${top - 4} ${x - 9} ${top - 26} ${x} ${top - 34}C${x + 9} ${top - 26} ${x + 13} ${top - 4} ${x} ${top + 6}Z" fill="${colors.bud}"/>` +
    `<path d="M${x} ${top + 4}C${x - 7} ${top - 6} ${x - 5} ${top - 22} ${x} ${top - 30}C${x - 1} ${top - 18} ${x + 1} ${top - 6} ${x} ${top + 4}Z" fill="${colors.budLight}"/>` +
    leaf(colors, x, top + 6, -125, 14, 6) +
    leaf(colors, x, top + 6, -55, 14, 6, true)
  );
}

function flower(colors: GardenColors, x: number, height: number): string {
  const top = SOIL_Y - height;
  const parts = [leafy(colors, x, height - 6, true), `<g class="scene-bloom" style="transform-origin:${x}px ${top}px">`];
  for (let petal = 0; petal < 7; petal++) {
    const angle = (petal * 360) / 7 - 90;
    const radians = (angle * Math.PI) / 180;
    const centerX = x + 17 * Math.cos(radians);
    const centerY = top + 17 * Math.sin(radians);
    parts.push(
      `<ellipse cx="${fmt(centerX)}" cy="${fmt(centerY)}" rx="15" ry="10" fill="${petal % 2 === 0 ? colors.petal : colors.petalDark}" transform="rotate(${Math.round(angle)} ${fmt(centerX)} ${fmt(centerY)})"/>`,
    );
  }
  parts.push(`<circle cx="${x}" cy="${top}" r="10" fill="${colors.heart}"/>`, `<circle cx="${x - 3}" cy="${top - 3}" r="3.5" fill="#fff" opacity=".7"/></g>`);
  return parts.join("");
}

function wilted(colors: GardenColors, x: number): string {
  const topY = SOIL_Y - 70;
  return (
    `<path d="M${x} ${SOIL_Y}C${x + 2} ${SOIL_Y - 40} ${x + 6} ${topY} ${x + 26} ${topY + 12}C${x + 38} ${topY + 20} ${x + 40} ${topY + 34} ${x + 36} ${topY + 44}" ` +
    `fill="none" stroke="${colors.wiltDark}" stroke-width="3" stroke-linecap="round"/>` +
    leaf(colors, x + 1, SOIL_Y - 26, -160, 24, 9, false, colors.wilt) +
    leaf(colors, x + 4, SOIL_Y - 48, 20, 22, 8, false, colors.wilt) +
    `<path d="M${x + 36} ${topY + 44}c-6 4-12 3-14-1 4-2 10-3 14 1z" fill="${colors.wilt}"/>` +
    leaf(colors, x + 20, SOIL_Y - 2, 8, 18, 6, false, colors.wilt)
  );
}

/** How tall each plant stands, for the halo and the tag above it. */
function plantHeight(stage: SceneStage, index: number): number {
  switch (stage) {
    case "SAVED":
      return 8;
    case "PREPARING":
      return 40;
    case "REJECTED":
      return 74;
    case "APPLIED":
      return 116 + (index % 2) * 12;
    case "INTERVIEW":
      return 168 + (index % 2) * 8 + 34;
    case "OFFER":
      return 232 + 28;
  }
}

function plant(colors: GardenColors, stage: SceneStage, index: number, x: number): string {
  switch (stage) {
    case "SAVED":
      return seed(colors, x);
    case "PREPARING":
      return sprout(colors, x);
    case "REJECTED":
      return wilted(colors, x - 12);
    case "APPLIED":
      return leafy(colors, x, 112 + (index % 2) * 12, index % 2 === 1);
    case "INTERVIEW":
      return bud(colors, x, 168 + (index % 2) * 8);
    case "OFFER":
      return flower(colors, x, 232);
  }
}

export function drawGarden(model: SceneModel, { hue, night, prefix }: { hue: number; night: boolean; prefix: string }): SceneDrawing {
  const palette = skyPalette(hue, night);
  const colors = gardenColors(hue);
  const slotCount = Math.max(model.slots.length, 3);
  const planterLeft = PLANTER_RIGHT - SLOT * slotCount;
  const slotX = (index: number) => Math.round(planterLeft + SLOT * (index + 0.5));
  const left = planterLeft - 14;
  const right = PLANTER_RIGHT + 14;

  const parts = [
    `<defs><radialGradient id="${prefix}-halo"><stop offset="0" stop-color="${colors.heart}" stop-opacity=".9"/><stop offset="1" stop-color="${colors.heart}" stop-opacity="0"/></radialGradient></defs>`,
    skyRect(palette, `${prefix}-sky`, WIDTH, HEIGHT),
    sun(palette, `${prefix}-sun`, 1322, 40, 40, 3.8),
    cloud(palette, Math.min(590, planterLeft + 60), 64, 0.7, 0.6),
    hills(palette.ground[0], WIDTH, HEIGHT, 352, 12, 4),
    hills(palette.ground[1], WIDTH, HEIGHT, 396, 10, 9),
    // the planter
    `<ellipse cx="${(left + right) / 2}" cy="452" rx="${(right - left) / 2 + 30}" ry="10" fill="${colors.potShade}" opacity=".25"/>`,
    `<rect x="${left}" y="${SOIL_Y - 6}" width="${right - left}" height="16" rx="6" fill="${colors.soil}"/>`,
    `<path d="M${left} ${SOIL_Y + 4}H${right}L${right - 10} 452H${left + 10}Z" fill="${colors.potFace}"/>`,
    `<rect x="${left - 6}" y="${SOIL_Y - 2}" width="${right - left + 12}" height="16" rx="5" fill="${colors.potTop}"/>`,
    `<path d="M${left + 10} 446H${right - 10}" stroke="${colors.potShade}" stroke-width="6"/>`,
  ];

  model.groups.forEach((group, groupIndex) => {
    const center = (slotX(group.first) + slotX(group.last)) / 2;
    parts.push(`<text x="${Math.round(center)}" y="410" text-anchor="middle" fill="#fff" font-size="13" font-weight="500">${escapeXml(group.label)}</text>`);
    if (groupIndex < model.groups.length - 1) {
      const separator = Math.round(planterLeft + SLOT * (group.last + 1));
      parts.push(`<path d="M${separator} 394V424" stroke="#fff" stroke-opacity=".22"/>`);
    }
  });

  const focusIndex = model.slots.findIndex((slot) => slot.focus);
  if (focusIndex >= 0) {
    const top = SOIL_Y - plantHeight(model.slots[focusIndex].stage, focusIndex);
    parts.push(`<circle class="scene-pulse" cx="${slotX(focusIndex)}" cy="${top + 14}" r="38" fill="url(#${prefix}-halo)"/>`);
  }

  model.slots.forEach((slot, index) => {
    parts.push(`<g class="scene-sway" style="transform-origin:${slotX(index)}px ${SOIL_Y}px;animation-delay:${fmt(-index * 0.7)}s">${plant(colors, slot.stage, index, slotX(index))}</g>`);
  });

  if (model.sentSpan) {
    const bracketLeft = Math.max(slotX(model.sentSpan.first) - 30, planterLeft - 10);
    const bracketRight = Math.min(slotX(model.sentSpan.last) + 34, WIDTH - 10);
    const middle = (bracketLeft + bracketRight) / 2;
    const text = `envoyée${model.sentTotal > 1 ? "s" : ""} en tout`;
    parts.push(
      `<path d="M${bracketLeft} 100V88H${bracketRight}V100" fill="none" stroke="${palette.ink}" stroke-opacity=".35" stroke-width="1.5"/>`,
      `<rect x="${Math.round(middle - 82)}" y="74" width="164" height="28" rx="14" fill="${palette.sky[1]}"/>`,
      `<text x="${Math.round(middle)}" y="93" text-anchor="middle" fill="${palette.ink}" font-size="14"><tspan font-size="17" font-weight="600">${model.sentTotal}</tspan> ${text}</text>`,
    );
  }

  return {
    width: WIDTH,
    height: HEIGHT,
    body: parts.join(""),
    // The planter and the sun, for a narrow screen.
    crop: { x: Math.max(0, planterLeft - 40), y: 20, width: WIDTH - Math.max(0, planterLeft - 40), height: 420 },
  };
}
