/**
 * The soft, illustrated forest of the three forest ambiances: moss drawn as
 * cushions with a cloud-shaped edge, gilled toadstools, bracket fungi on the
 * bark and families of mushrooms standing in their own little mound.
 *
 * Like the rest of the scene kit, every function returns SVG markup and takes
 * a seeded random, so the same page always draws the same forest. The class
 * names it writes (forest-*) are animated by globals.css.
 */
import { fmt, type Random } from "@/lib/scenes/svg-kit";

export type Point = [number, number];

/** Points every `spacing` units along a polyline. */
export function resample(points: Point[], spacing = 2.5): Point[] {
  const result: Point[] = [points[0]];
  for (let index = 1; index < points.length; index++) {
    const [startX, startY] = points[index - 1];
    const [endX, endY] = points[index];
    const count = Math.max(1, Math.floor(Math.hypot(endX - startX, endY - startY) / spacing));
    for (let step = 1; step <= count; step++) {
      const progress = step / count;
      result.push([startX + (endX - startX) * progress, startY + (endY - startY) * progress]);
    }
  }
  return result;
}

/** Offsets a polyline along its normal by a soft wave, for a lobed edge. */
export function waveLine(random: Random, points: Point[], amplitude: number, period: number): Point[] {
  const phase = random.uniform(0, Math.PI * 2);
  let distance = 0;
  return points.map(([x, y], index) => {
    if (index > 0) distance += Math.hypot(x - points[index - 1][0], y - points[index - 1][1]);
    const previous = points[Math.max(0, index - 1)];
    const following = points[Math.min(points.length - 1, index + 1)];
    const tangentX = following[0] - previous[0];
    const tangentY = following[1] - previous[1];
    const length = Math.hypot(tangentX, tangentY) || 1;
    const offset = amplitude * (0.5 + 0.5 * Math.sin((distance / period) * Math.PI * 2 + phase)) * (0.7 + 0.3 * Math.sin(distance / (period * 2.7)));
    return [x + (-tangentY / length) * offset, y + (tangentX / length) * offset];
  });
}

/** Turns a base line into a cloud edge: round bumps bulging outward. */
function scallop(random: Random, line: Point[], outward: number, size: [number, number], spacing: number): Point[] {
  const base = resample(line, spacing);
  const lengths = [0];
  for (let index = 1; index < base.length; index++) {
    lengths.push(lengths[index - 1] + Math.hypot(base[index][0] - base[index - 1][0], base[index][1] - base[index - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  const nodes = [0];
  while (nodes[nodes.length - 1] < total) nodes.push(Math.min(total, nodes[nodes.length - 1] + 2 * random.uniform(size[0], size[1])));
  let nodeIndex = 0;
  return base.map(([x, y], index) => {
    const distance = lengths[index];
    while (nodeIndex < nodes.length - 2 && distance > nodes[nodeIndex + 1]) nodeIndex += 1;
    const start = nodes[nodeIndex];
    const end = nodes[nodeIndex + 1] ?? start;
    const progress = (distance - start) / Math.max(1e-6, end - start);
    const previous = base[Math.max(0, index - 1)];
    const following = base[Math.min(base.length - 1, index + 1)];
    const tangentX = following[0] - previous[0];
    const tangentY = following[1] - previous[1];
    const norm = Math.hypot(tangentX, tangentY) || 1;
    const bulge = ((end - start) / 2) * 0.55 * Math.sin(Math.PI * Math.min(1, Math.max(0, progress))) ** 0.8;
    return [x + (-tangentY / norm) * outward * bulge, y + (tangentX / norm) * outward * bulge];
  });
}

export type CushionColors = { shadow: string; body: string; light: string; dot: string; fleck: string };

export const CUSHION: CushionColors = { shadow: "#6a9452", body: "#8db86c", light: "#acd08a", dot: "#7aa45d", fleck: "#d3e7ad" };

const polyline = (points: Point[]) => points.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(" L");

/**
 * A moss cushion between an attached edge (bark, branch, ground) and a free
 * edge drawn as a cloud. Both edges run the same way; outward is +1 when the
 * free edge's left normal points away from the moss. `spacing` sets how finely
 * the edge is drawn: a long cushion can afford a coarser one.
 */
export function cushion(
  random: Random,
  attached: Point[],
  freeBase: Point[],
  outward: number,
  { colors = CUSHION, size = [7, 12], lightRatio = 0.5, spacing = 1.5 }: { colors?: CushionColors; size?: [number, number]; lightRatio?: number; spacing?: number } = {},
): string {
  const free = scallop(random, freeBase, outward, size, spacing);
  const anchor = resample(attached, 6);
  const middleBase: Point[] = freeBase.map(([freeX, freeY], index) => {
    const [anchorX, anchorY] = anchor[Math.min(anchor.length - 1, Math.floor((index / freeBase.length) * anchor.length))];
    return [anchorX + (freeX - anchorX) * lightRatio, anchorY + (freeY - anchorY) * lightRatio];
  });
  const middle = scallop(random, middleBase, outward, [size[0] * 0.7, size[1] * 0.7], spacing);
  const shape = (edge: Point[]) => `M${polyline([...anchor, ...[...edge].reverse()])}Z`;
  // The shadow only drops below the free edge: the attached edge stays put, so
  // a mound standing on something shows no dark strip under its base.
  const parts = [
    `<path d="${shape(free.map(([x, y]) => [x, y + 2.5] as Point))}" fill="${colors.shadow}"/>`,
    `<path d="${shape(free)}" fill="${colors.body}"/>`,
    `<path d="${shape(middle)}" fill="${colors.light}"/>`,
  ];
  const dots: string[] = [];
  const flecks: string[] = [];
  const stride = Math.max(2, Math.round(7.5 / spacing));
  for (let index = 0; index < free.length - 1; index += stride) {
    const [freeX, freeY] = free[index];
    const [middleX, middleY] = middle[Math.min(middle.length - 1, Math.floor((index / free.length) * middle.length))];
    const progress = random.uniform(0.2, 0.8);
    dots.push(`<circle cx="${fmt(middleX + (freeX - middleX) * progress)}" cy="${fmt(middleY + (freeY - middleY) * progress)}" r="${fmt(random.uniform(0.9, 1.5))}"/>`);
    if (random.next() < 0.35) {
      const [anchorX, anchorY] = anchor[Math.min(anchor.length - 1, Math.floor((index / free.length) * anchor.length))];
      const depth = random.uniform(0.3, 0.8);
      flecks.push(`<circle cx="${fmt(anchorX + (middleX - anchorX) * depth)}" cy="${fmt(anchorY + (middleY - anchorY) * depth)}" r="${fmt(random.uniform(0.9, 1.4))}"/>`);
    }
  }
  parts.push(`<g fill="${colors.dot}">${dots.join("")}</g><g fill="${colors.fleck}">${flecks.join("")}</g>`);
  return parts.join("");
}

/** A low cushion standing on the ground; `floor` sinks its base below the visible edge. */
export function cushionMound(random: Random, centerX: number, baseY: number, width: number, height: number, { floor, colors = CUSHION }: { floor?: number; colors?: CushionColors } = {}): string {
  const bottom = floor ?? baseY + 3;
  const xs = Array.from({ length: 41 }, (_, step) => centerX - width / 2 + (width * step) / 40);
  const attached: Point[] = xs.map((x) => [x, bottom]);
  const free: Point[] = xs.map((x, step) => [x, Math.min(bottom, baseY + 3) - height * Math.sin((Math.PI * step) / 40) ** 0.5]);
  return cushion(random, attached, free, -1, { colors, size: [5, 8], lightRatio: 0.45 });
}

// ---------- toadstools ----------

export type ToadstoolColors = {
  cap: string;
  capLight: string;
  capDark: string;
  cap2: string;
  cap2Light: string;
  cap2Dark: string;
  gills: string;
  gillsLine: string;
  stem: string;
  stemLight: string;
  stemShade: string;
  wart: string;
};

/** The gradients a toadstool drawn with `prefix` refers to. */
export function toadstoolDefs(prefix: string, colors: ToadstoolColors): string {
  return (
    `<linearGradient id="${prefix}-stem"><stop offset="0" stop-color="${colors.stemLight}"/><stop offset=".6" stop-color="${colors.stem}"/><stop offset="1" stop-color="${colors.stemShade}"/></linearGradient>` +
    `<radialGradient id="${prefix}-cap" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="${colors.capLight}"/><stop offset=".55" stop-color="${colors.cap}"/><stop offset="1" stop-color="${colors.capDark}"/></radialGradient>` +
    `<radialGradient id="${prefix}-cap2" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="${colors.cap2Light}"/><stop offset=".55" stop-color="${colors.cap2}"/><stop offset="1" stop-color="${colors.cap2Dark}"/></radialGradient>`
  );
}

/**
 * A gilled mushroom: bulbous base, tapered stem with a skirt, domed cap with
 * its gills underneath, a soft highlight and a few warts. openness 0 is a
 * closed bud, 1 a flat open cap. `prefix` names the gradients of toadstoolDefs.
 */
export function toadstool(
  random: Random,
  prefix: string,
  x: number,
  baseY: number,
  height: number,
  capWidth: number,
  colors: ToadstoolColors,
  { lean = 0, openness = 0.5, variant = "cap", warts = true, ring = true }: { lean?: number; openness?: number; variant?: "cap" | "cap2"; warts?: boolean; ring?: boolean } = {},
): string {
  const stemWidth = Math.max(3, capWidth * 0.18);
  const topX = x + lean;
  const topY = baseY - height;
  const capHeight = capWidth * (0.58 - 0.3 * openness);
  const rimY = topY + capHeight * 0.1;
  const half = capWidth / 2;
  const parts: string[] = [];
  parts.push(
    `<path d="M${fmt(x - stemWidth * 0.95)} ${fmt(baseY)} C${fmt(x - stemWidth * 1.25)} ${fmt(baseY - stemWidth * 1.1)} ${fmt(x - stemWidth * 0.5)} ${fmt(baseY - stemWidth * 1.6)} ` +
      `${fmt(x - stemWidth * 0.48)} ${fmt(baseY - height * 0.35)} C${fmt(x - stemWidth * 0.45)} ${fmt(baseY - height * 0.7)} ${fmt(topX - stemWidth * 0.4)} ${fmt(topY + 4)} ${fmt(topX - stemWidth * 0.36)} ${fmt(topY)} ` +
      `L${fmt(topX + stemWidth * 0.36)} ${fmt(topY)} C${fmt(topX + stemWidth * 0.4)} ${fmt(topY + 4)} ${fmt(x + stemWidth * 0.45)} ${fmt(baseY - height * 0.7)} ${fmt(x + stemWidth * 0.48)} ${fmt(baseY - height * 0.35)} ` +
      `C${fmt(x + stemWidth * 0.5)} ${fmt(baseY - stemWidth * 1.6)} ${fmt(x + stemWidth * 1.25)} ${fmt(baseY - stemWidth * 1.1)} ${fmt(x + stemWidth * 0.95)} ${fmt(baseY)}Z" fill="url(#${prefix}-stem)"/>`,
    `<path d="M${fmt(x - stemWidth * 0.1)} ${fmt(baseY - stemWidth)} Q${fmt((x + topX) / 2 - stemWidth * 0.15)} ${fmt(baseY - height * 0.5)} ${fmt(topX - stemWidth * 0.12)} ${fmt(topY + height * 0.2)}" stroke="${colors.stemShade}" stroke-width=".8" fill="none" opacity=".7"/>`,
  );
  if (ring && height > 16) {
    const ringY = topY + height * 0.24;
    const ringX = topX + (x - topX) * 0.24;
    parts.push(
      `<path d="M${fmt(ringX - stemWidth * 0.55)} ${fmt(ringY - 2)} Q${fmt(ringX)} ${fmt(ringY + 1)} ${fmt(ringX + stemWidth * 0.55)} ${fmt(ringY - 2)} ` +
        `L${fmt(ringX + stemWidth * 0.95)} ${fmt(ringY + stemWidth * 0.55)} Q${fmt(ringX)} ${fmt(ringY + stemWidth * 1.05)} ${fmt(ringX - stemWidth * 0.95)} ${fmt(ringY + stemWidth * 0.55)}Z" ` +
        `fill="${colors.stemLight}" stroke="${colors.stemShade}" stroke-width=".7"/>`,
    );
  }
  const gillDepth = Math.max(2, capWidth * (0.05 + 0.08 * openness));
  parts.push(`<ellipse cx="${fmt(topX)}" cy="${fmt(rimY)}" rx="${fmt(half * 0.95)}" ry="${fmt(gillDepth)}" fill="${colors.gills}"/>`);
  const lines = Math.max(5, Math.floor(capWidth / 3.2));
  const gills: string[] = [];
  for (let index = 0; index < lines; index++) {
    const progress = (index + 0.5) / lines;
    const gillX = topX - half * 0.9 + capWidth * 0.9 * progress;
    gills.push(`M${fmt(topX + (gillX - topX) * 0.15)} ${fmt(rimY + gillDepth * 0.15)} L${fmt(gillX)} ${fmt(rimY + gillDepth * 0.55 * Math.sin(Math.PI * progress))}`);
  }
  parts.push(`<path d="${gills.join("")}" stroke="${colors.gillsLine}" stroke-width=".6"/>`);
  const wave = capWidth * 0.025;
  parts.push(
    `<path d="M${fmt(topX - half)} ${fmt(rimY)} C${fmt(topX - half * 1.02)} ${fmt(rimY - capHeight * 1.3)} ${fmt(topX + half * 1.02)} ${fmt(rimY - capHeight * 1.3)} ${fmt(topX + half)} ${fmt(rimY)} ` +
      `Q${fmt(topX + half * 0.5)} ${fmt(rimY - wave * 3)} ${fmt(topX + half * 0.2)} ${fmt(rimY - wave)} Q${fmt(topX - half * 0.3)} ${fmt(rimY - wave * 3.5)} ${fmt(topX - half)} ${fmt(rimY)}Z" fill="url(#${prefix}-${variant})"/>`,
    `<path d="M${fmt(topX - half * 0.92)} ${fmt(rimY - 1)} Q${fmt(topX)} ${fmt(rimY - wave * 4)} ${fmt(topX + half * 0.92)} ${fmt(rimY - 1)}" stroke="${variant === "cap" ? colors.capDark : colors.cap2Dark}" stroke-width="1" fill="none" opacity=".5"/>`,
    `<ellipse cx="${fmt(topX - half * 0.32)}" cy="${fmt(rimY - capHeight * 0.72)}" rx="${fmt(capWidth * 0.14)}" ry="${fmt(capHeight * 0.13)}" fill="#fff" opacity=".45" ` +
      `transform="rotate(-24 ${fmt(topX - half * 0.32)} ${fmt(rimY - capHeight * 0.72)})"/>`,
  );
  if (warts) {
    for (let index = 0; index < Math.max(3, Math.floor(capWidth / 6)); index++) {
      const angle = random.uniform(0.15, 0.85) * Math.PI;
      const distance = random.uniform(0.25, 0.9);
      const wartX = topX - Math.cos(angle) * half * distance * 0.9;
      const wartY = rimY - Math.sin(angle) * capHeight * (0.35 + 0.6 * (1 - distance * 0.5));
      parts.push(
        `<ellipse cx="${fmt(wartX)}" cy="${fmt(wartY)}" rx="${fmt(capWidth * random.uniform(0.025, 0.05))}" ry="${fmt(capWidth * random.uniform(0.02, 0.035))}" fill="${colors.wart}" opacity=".92"/>`,
      );
    }
  }
  return parts.join("");
}

/**
 * Wraps a drawing so a CSS animation turns or scales it around (x, y): the
 * stylesheet's transform applies to the middle group, whose origin is that point.
 */
export function pivot(x: number, y: number, className: string, inner: string, delay = 0): string {
  const style = delay ? ` style="animation-delay:${delay.toFixed(2)}s"` : "";
  return `<g transform="translate(${fmt(x)} ${fmt(y)})"><g class="${className}"${style}><g transform="translate(${fmt(-x)} ${fmt(-y)})">${inner}</g></g></g>`;
}

export type FamilyColors = { toadstool: ToadstoolColors; cushion: CushionColors; spore: string };

/**
 * A family of mushrooms of different ages in their moss mound. Touched, the
 * caps bounce and puff a few spores (see globals.css).
 */
export function mushroomFamily(random: Random, prefix: string, x: number, baseY: number, scale: number, colors: FamilyColors, count: number, floor?: number): string {
  const parts = [`<g class="forest-fungi forest-touch">`];
  const sizes = [1, 0.72, 0.5, 0.36, 0.3];
  const members = Array.from({ length: count }, (_, index) => ({
    offset: (index - (count - 1) / 2) * 13 * scale * random.uniform(0.8, 1.2),
    size: scale * sizes[index % 5],
  })).sort((first, second) => second.size - first.size);
  members.forEach(({ offset, size }, order) => {
    const variant = order === 1 ? "cap2" : "cap";
    const stemHeight = 46 * size * random.uniform(0.85, 1.15);
    const drawing = toadstool(random, prefix, x + offset, baseY, stemHeight, 32 * size * random.uniform(0.9, 1.1), colors.toadstool, {
      lean: offset * 0.35,
      openness: Math.min(1, 0.25 + size * 0.6),
      variant,
      warts: variant === "cap",
      ring: size > 0.45,
    });
    parts.push(pivot(x + offset, baseY, "forest-squash", drawing, order * 0.07));
    for (let spore = 0; spore < 3; spore++) {
      const sporeX = x + offset * 1.35 + random.uniform(-8, 8) * scale;
      const sporeY = baseY - stemHeight - random.uniform(4, 10) * scale;
      parts.push(
        `<circle class="forest-spore" cx="${fmt(sporeX)}" cy="${fmt(sporeY)}" r="${fmt(random.uniform(1, 1.8))}" fill="${colors.spore}" style="animation-delay:${random.uniform(0, 0.5).toFixed(2)}s"/>`,
      );
    }
  });
  const left = Math.min(...members.map((member) => x + member.offset)) - 16 * scale - 6;
  const right = Math.max(...members.map((member) => x + member.offset)) + 16 * scale + 6;
  parts.push(cushionMound(random, (left + right) / 2, baseY, right - left, 8 * scale + 4, { floor, colors: colors.cushion }), "</g>");
  return parts.join("");
}

// ---------- bracket fungi ----------

export type BracketColors = { band0: string; band1: string; band2: string; band3: string; rim: string; shadow: string };

export const BRACKET: BracketColors = { band0: "#efe2cf", band1: "#d9bf9c", band2: "#c49b78", band3: "#f6ecdd", rim: "#fffaf0", shadow: "#3e3129" };

/** A bracket fungus in growth rings, with its shadow on the bark. side +1 grows rightward. */
export function bracket(x: number, y: number, width: number, side: number, colors: BracketColors): string {
  const height = width * 0.42;
  const tip = x + side * width;
  const parts = [
    `<path d="M${fmt(x)} ${fmt(y + height * 0.2)} Q${fmt(x + side * width * 0.6)} ${fmt(y + height * 0.95)} ${fmt(tip)} ${fmt(y + height * 0.25)}" stroke="${colors.shadow}" stroke-width="${fmt(height * 0.35)}" fill="none" stroke-linecap="round" opacity=".35"/>`,
  ];
  [colors.band0, colors.band1, colors.band2, colors.band1, colors.band3].forEach((color, index) => {
    const shrink = 1 - index * 0.17;
    const reach = x + side * width * shrink;
    const top = y - height * shrink * 0.9;
    parts.push(
      `<path d="M${fmt(x)} ${fmt(top + height * 0.25)} C${fmt(x + side * width * shrink * 0.35)} ${fmt(top - height * 0.15)} ${fmt(reach)} ${fmt(top + height * 0.2)} ${fmt(reach)} ${fmt(y + height * 0.05)} ` +
        `C${fmt(reach - side * width * shrink * 0.1)} ${fmt(y + height * 0.3)} ${fmt(x + side * width * shrink * 0.4)} ${fmt(y + height * 0.32)} ${fmt(x)} ${fmt(y + height * 0.28)}Z" fill="${color}"/>`,
    );
  });
  parts.push(
    `<path d="M${fmt(x + side * width * 0.08)} ${fmt(y + height * 0.3)} C${fmt(x + side * width * 0.45)} ${fmt(y + height * 0.36)} ${fmt(tip - side * width * 0.08)} ${fmt(y + height * 0.3)} ${fmt(tip)} ${fmt(y + height * 0.06)}" stroke="${colors.rim}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  );
  return parts.join("");
}

/** A point on the top of a bracket's outer band, `progress` from the bark (0) to the tip (1). */
export function bracketTop(x: number, y: number, width: number, side: number, progress: number): Point {
  const height = width * 0.42;
  const top = y - height * 0.9;
  const points: Point[] = [
    [x, top + height * 0.25],
    [x + side * width * 0.35, top - height * 0.15],
    [x + side * width, top + height * 0.2],
    [x + side * width, y + height * 0.05],
  ];
  const rest = 1 - progress;
  const weights = [rest ** 3, 3 * rest * rest * progress, 3 * rest * progress * progress, progress ** 3];
  return [weights.reduce((sum, weight, index) => sum + weight * points[index][0], 0), weights.reduce((sum, weight, index) => sum + weight * points[index][1], 0)];
}

export type Shelf = { x: number; y: number; width: number };

/** A stack of brackets; the top one is reported, for creatures to walk on. */
export function bracketGroup(random: Random, x: number, y: number, side: number, colors: BracketColors, sizes = [34, 24, 17]): { markup: string; top: Shelf } {
  const parts: string[] = [];
  let offsetY = 0;
  let top: Shelf = { x, y, width: sizes[0] };
  sizes.forEach((size, index) => {
    const width = size * random.uniform(0.9, 1.1);
    if (index === 0) top = { x, y, width };
    parts.push(bracket(x - side * index * 2, y + offsetY, width, side, colors));
    offsetY += width * random.uniform(0.42, 0.58);
  });
  return { markup: parts.join(""), top };
}
