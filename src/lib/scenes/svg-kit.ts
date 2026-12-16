/**
 * The drawing kit behind the home scenes: a seeded random, an OKLCH colour
 * helper and the small hand-drawn shapes (moss, ferns, mushrooms, butterflies,
 * fireflies) the scenes are built from.
 *
 * Everything returns SVG markup as a string, rendered on the server. The
 * random is seeded, so a scene drawn twice for the same applications is the
 * same picture: no flicker between two visits, nothing to hydrate.
 */

export type Random = {
  /** A number in [0, 1). */
  next: () => number;
  /** A number in [low, high). */
  uniform: (low: number, high: number) => number;
  pick: <Item>(items: readonly Item[]) => Item;
};

/** mulberry32: small, fast and good enough for scattering moss. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    uniform: (low, high) => low + (high - low) * next(),
    pick: (items) => items[Math.floor(next() * items.length)],
  };
}

/** A coordinate with at most one decimal, without trailing zeros. */
export function fmt(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/** Text from the database (a company name) placed inside the markup. */
export function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function srgbChannel(linear: number): number {
  const clamped = Math.min(1, Math.max(0, linear));
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

/** An OKLCH colour as hexadecimal, its chroma lowered until it fits the screen. */
export function lch(lightness: number, chroma: number, hue: number): string {
  let currentChroma = chroma;
  let channels: [number, number, number] = [0, 0, 0];
  for (;;) {
    const greenRed = currentChroma * Math.cos(toRadians(hue));
    const blueYellow = currentChroma * Math.sin(toRadians(hue));
    const long = (lightness + 0.3963 * greenRed + 0.2158 * blueYellow) ** 3;
    const medium = (lightness - 0.1056 * greenRed - 0.0639 * blueYellow) ** 3;
    const short = (lightness - 0.0894 * greenRed - 1.2915 * blueYellow) ** 3;
    channels = [
      4.0767 * long - 3.3077 * medium + 0.231 * short,
      -1.2685 * long + 2.6098 * medium - 0.3413 * short,
      -0.0042 * long - 0.7034 * medium + 1.7076 * short,
    ];
    if (currentChroma < 0.004 || channels.every((value) => value >= -0.002 && value <= 1.002)) break;
    currentChroma *= 0.94;
  }
  return (
    "#" +
    channels
      .map((value) =>
        Math.round(srgbChannel(value) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

// ---------- light ----------

export function glowGradient(id: string, color: string, strength = 0.85): string {
  return (
    `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${strength}"/>` +
    `<stop offset=".45" stop-color="${color}" stop-opacity="${(strength * 0.35).toFixed(2)}"/>` +
    `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
  );
}

/** A firefly; `gradientId` names a glowGradient declared in the scene's defs.
 * The class lets the stylesheet make it pulse. */
export function firefly(x: number, y: number, radius: number, color: string, gradientId: string, delay = 0): string {
  return (
    `<g class="scene-firefly" style="animation-delay:${fmt(delay)}s">` +
    `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(radius * 4)}" fill="url(#${gradientId})"/>` +
    `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(radius)}" fill="${color}"/></g>`
  );
}

export function sparkle(x: number, y: number, size: number, color: string, opacity = 0.9): string {
  const tip = size;
  const waist = size * 0.15;
  return (
    `<path class="scene-sparkle" d="M${fmt(x)} ${fmt(y - tip)} Q${fmt(x + waist)} ${fmt(y - waist)} ${fmt(x + tip)} ${fmt(y)} ` +
    `Q${fmt(x + waist)} ${fmt(y + waist)} ${fmt(x)} ${fmt(y + tip)} Q${fmt(x - waist)} ${fmt(y + waist)} ${fmt(x - tip)} ${fmt(y)} ` +
    `Q${fmt(x - waist)} ${fmt(y - waist)} ${fmt(x)} ${fmt(y - tip)}Z" fill="${color}" opacity="${opacity}"/>`
  );
}

// ---------- sky and ground (the garden) ----------

export type SkyPalette = {
  sky: [string, string, string, string];
  sun: string;
  ground: [string, string, string];
  ink: string;
  line: string;
  cloud: string;
  night: boolean;
};

/** The sky of the garden for a hue: dawn by day, dusk at night. The light
 * of the sun is golden (hue 70) and the sky leans toward it on the right. */
export function skyPalette(hue: number, night: boolean): SkyPalette {
  const light = 70;
  const shift = ((((light - hue + 540) % 360) + 360) % 360) - 180;
  const toward = (ratio: number) => hue + shift * ratio;
  if (night) {
    return {
      sky: [lch(0.17, 0.03, hue), lch(0.25, 0.07, toward(0.1)), lch(0.42, 0.13, toward(0.45)), lch(0.68, 0.16, toward(0.8))],
      sun: lch(0.95, 0.05, light),
      ground: [lch(0.36, 0.1, toward(0.2)), lch(0.27, 0.07, toward(0.08)), lch(0.19, 0.04, hue)],
      ink: "#f6f3f0",
      line: lch(0.88, 0.09, light),
      cloud: lch(0.45, 0.06, hue),
      night,
    };
  }
  return {
    sky: [lch(0.955, 0.025, hue), lch(0.91, 0.055, hue), lch(0.84, 0.1, toward(0.35)), lch(0.86, 0.1, toward(0.8))],
    sun: lch(0.96, 0.05, light + 20),
    ground: [lch(0.8, 0.105, hue), lch(0.68, 0.135, hue), lch(0.53, 0.15, hue)],
    ink: lch(0.26, 0.08, hue),
    line: "#ffffff",
    cloud: "#ffffff",
    night,
  };
}

export function skyRect(palette: SkyPalette, id: string, width: number, height: number): string {
  const stops = palette.sky
    .map((color, index) => `<stop offset="${[0, 0.42, 0.75, 1][index]}" stop-color="${color}"/>`)
    .join("");
  return `<defs><linearGradient id="${id}" x2="1" y2=".35">${stops}</linearGradient></defs><rect width="${width}" height="${height}" fill="url(#${id})"/>`;
}

export function sun(palette: SkyPalette, id: string, x: number, y: number, radius: number, halo = 3.4): string {
  const glow = palette.night ? palette.line : palette.sun;
  return (
    `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${glow}" stop-opacity=".9"/><stop offset=".45" stop-color="${glow}" stop-opacity=".32"/>` +
    `<stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs>` +
    `<circle cx="${x}" cy="${y}" r="${Math.round(radius * halo)}" fill="url(#${id})"/><circle cx="${x}" cy="${y}" r="${radius}" fill="${palette.sun}"/>`
  );
}

export function cloud(palette: SkyPalette, x: number, y: number, scale = 1, opacity = 0.5): string {
  return (
    `<g class="scene-cloud" transform="translate(${x},${y}) scale(${scale})" fill="${palette.cloud}" opacity="${opacity}"><rect x="-90" y="-16" width="190" height="32" rx="16"/>` +
    `<circle cx="-34" cy="-22" r="30"/><circle cx="14" cy="-34" r="38"/><circle cx="54" cy="-16" r="24"/></g>`
  );
}

/** A band of rolling hills. layer 1 is far and pale, 3 is near and deep. */
export function hills(color: string, width: number, height: number, baseY: number, amplitude: number, seed: number): string {
  const random = createRandom(seed);
  const phases = [random.uniform(0, 6.3), random.uniform(0, 6.3), random.uniform(0, 6.3)];
  const at = (x: number) =>
    baseY - amplitude * (Math.sin(x / 190 + phases[0]) + 0.5 * Math.sin(x / 83 + phases[1]) + 0.18 * Math.sin(x / 31 + phases[2]));
  let path = `M0 ${height}`;
  for (let x = 0; x < width + 8; x += 8) path += `L${x} ${at(x).toFixed(1)}`;
  return `<path d="${path}V${height}Z" fill="${color}"/>`;
}

// ---------- moss and plants ----------

/** A cushion of moss: many small overlapping discs, darker underneath. */
export function moss(random: Random, x: number, y: number, width: number, height: number, greens: string[], density = 1, opacity = 1): string {
  const parts = [`<g opacity="${opacity}">`];
  const count = Math.floor(((width * height) / 28) * density);
  for (let index = 0; index < count; index++) {
    const dx = random.uniform(0, width);
    const dy = random.uniform(0, height);
    const edge = Math.abs(dx / width - 0.5) * 2;
    if (dy < height * edge * 0.7 * random.uniform(0.6, 1.2)) continue;
    const radius = random.uniform(1.6, 4.2);
    const shade = greens[Math.min(greens.length - 1, Math.floor((dy / height) * greens.length * random.uniform(0.6, 1.1)))];
    parts.push(`<circle cx="${fmt(x + dx)}" cy="${fmt(y + dy)}" r="${fmt(radius)}" fill="${shade}"/>`);
  }
  parts.push("</g>");
  return parts.join("");
}

/** A fern frond: a curved stem with paired leaflets shrinking toward the tip. */
export function fern(x: number, y: number, length: number, angle: number, color: string, random: Random, leaflets = 11, opacity = 1): string {
  const start = toRadians(angle);
  const curl = random.uniform(-0.25, 0.25);
  const points: [number, number, number][] = [];
  for (let step = 0; step <= leaflets; step++) {
    const progress = step / leaflets;
    const bend = start + curl * progress * 1.8;
    points.push([x + Math.cos(bend) * length * progress, y + Math.sin(bend) * length * progress, bend]);
  }
  const stemPath = "M" + points.map(([pointX, pointY]) => `${fmt(pointX)} ${fmt(pointY)}`).join(" L");
  const parts = [`<g opacity="${opacity}"><path d="${stemPath}" fill="none" stroke="${color}" stroke-width="2"/>`];
  points.slice(1, -1).forEach(([pointX, pointY, bend], offset) => {
    const step = offset + 1;
    const size = length * 0.3 * (1 - step / leaflets) + 3;
    for (const side of [-1, 1]) {
      const leafAngle = bend + side * 1.05;
      const tipX = pointX + Math.cos(leafAngle) * size;
      const tipY = pointY + Math.sin(leafAngle) * size;
      const middleX = pointX + Math.cos(leafAngle + side * 0.35) * size * 0.55;
      const middleY = pointY + Math.sin(leafAngle + side * 0.35) * size * 0.55;
      parts.push(
        `<path d="M${fmt(pointX)} ${fmt(pointY)} Q${fmt(middleX)} ${fmt(middleY)} ${fmt(tipX)} ${fmt(tipY)} ` +
          `Q${fmt((pointX + tipX) / 2)} ${fmt((pointY + tipY) / 2)} ${fmt(pointX)} ${fmt(pointY)}Z" fill="${color}"/>`,
      );
    }
  });
  parts.push("</g>");
  return parts.join("");
}

/** Slim trees far away, fading into the mist. */
export function farTrees(random: Random, width: number, baseY: number, color: string, count: number, opacity: number, minWidth = 10, maxWidth = 26, top = -20): string {
  const parts = [`<g fill="${color}" opacity="${opacity}">`];
  for (let index = 0; index < count; index++) {
    const x = random.uniform(-20, width + 20);
    const trunkWidth = random.uniform(minWidth, maxWidth);
    parts.push(
      `<path d="M${fmt(x - trunkWidth / 2)} ${fmt(baseY)} C${fmt(x - trunkWidth * 0.4)} ${fmt(baseY * 0.5)} ${fmt(x - trunkWidth * 0.3)} ${top} ${fmt(x - trunkWidth * 0.25)} ${top} ` +
        `L${fmt(x + trunkWidth * 0.25)} ${top} C${fmt(x + trunkWidth * 0.3)} ${top} ${fmt(x + trunkWidth * 0.4)} ${fmt(baseY * 0.5)} ${fmt(x + trunkWidth / 2)} ${fmt(baseY)}Z"/>`,
    );
    if (random.next() < 0.5) {
      const branchY = random.uniform(top + 60, baseY * 0.6);
      const side = random.next() < 0.5 ? -1 : 1;
      parts.push(
        `<path d="M${fmt(x)} ${fmt(branchY)} Q${fmt(x + side * 30)} ${fmt(branchY - 20)} ${fmt(x + side * 54)} ${fmt(branchY - 46)}" stroke="${color}" stroke-width="3" fill="none"/>`,
      );
    }
  }
  parts.push("</g>");
  return parts.join("");
}

// ---------- mushrooms ----------

export type MushroomColors = {
  cap: string;
  capDark: string;
  gills: string;
  stem: string;
  stemShade: string;
  highlight: string;
};

/** openness 0 is a closed bud, 1 a flat open cap. `glowId` names a gradient. */
export function mushroom(
  x: number,
  baseY: number,
  height: number,
  capWidth: number,
  colors: MushroomColors,
  { openness = 0.6, lean = 0, glowId, spots = false }: { openness?: number; lean?: number; glowId?: string; spots?: boolean } = {},
): string {
  const capHeight = capWidth * (0.62 - 0.32 * openness);
  const stemWidth = Math.max(3, capWidth * 0.2);
  const topX = x + lean;
  const topY = baseY - height;
  const parts: string[] = [];
  if (glowId) {
    parts.push(`<circle cx="${fmt(topX)}" cy="${fmt(topY - capHeight * 0.3)}" r="${fmt(capWidth * 1.5)}" fill="url(#${glowId})"/>`);
  }
  parts.push(
    `<path d="M${fmt(x - stemWidth * 0.75)} ${fmt(baseY)} ` +
      `C${fmt(x - stemWidth * 0.5)} ${fmt(baseY - height * 0.4)} ${fmt(topX - stemWidth * 0.55)} ${fmt(topY + height * 0.2)} ${fmt(topX - stemWidth * 0.45)} ${fmt(topY)} ` +
      `L${fmt(topX + stemWidth * 0.45)} ${fmt(topY)} ` +
      `C${fmt(topX + stemWidth * 0.55)} ${fmt(topY + height * 0.2)} ${fmt(x + stemWidth * 0.5)} ${fmt(baseY - height * 0.4)} ${fmt(x + stemWidth * 0.75)} ${fmt(baseY)}Z" ` +
      `fill="${colors.stem}"/>` +
      `<path d="M${fmt(topX + stemWidth * 0.1)} ${fmt(topY)} C${fmt(topX + stemWidth * 0.3)} ${fmt(topY + height * 0.3)} ${fmt(x + stemWidth * 0.35)} ${fmt(baseY - height * 0.3)} ${fmt(x + stemWidth * 0.6)} ${fmt(baseY)} ` +
      `L${fmt(x + stemWidth * 0.75)} ${fmt(baseY)} C${fmt(x + stemWidth * 0.5)} ${fmt(baseY - height * 0.4)} ${fmt(topX + stemWidth * 0.55)} ${fmt(topY + height * 0.2)} ${fmt(topX + stemWidth * 0.45)} ${fmt(topY)}Z" ` +
      `fill="${colors.stemShade}"/>`,
  );
  const left = topX - capWidth / 2;
  const right = topX + capWidth / 2;
  const rim = topY + capHeight * 0.12;
  parts.push(
    `<ellipse cx="${fmt(topX)}" cy="${fmt(rim)}" rx="${fmt((capWidth / 2) * 0.94)}" ry="${fmt(Math.max(1.5, capWidth * 0.07 * (0.4 + openness)))}" fill="${colors.gills}"/>`,
  );
  parts.push(
    `<path d="M${fmt(left)} ${fmt(rim)} C${fmt(left)} ${fmt(rim - capHeight * 1.25)} ${fmt(right)} ${fmt(rim - capHeight * 1.25)} ${fmt(right)} ${fmt(rim)} ` +
      `Q${fmt(topX)} ${fmt(rim - capHeight * 0.18)} ${fmt(left)} ${fmt(rim)}Z" fill="${colors.cap}"/>` +
      `<path d="M${fmt(topX + capWidth * 0.08)} ${fmt(rim - capHeight * 0.93)} C${fmt(right - capWidth * 0.05)} ${fmt(rim - capHeight * 0.85)} ${fmt(right)} ${fmt(rim - capHeight * 0.3)} ${fmt(right)} ${fmt(rim)} ` +
      `Q${fmt(topX + capWidth * 0.25)} ${fmt(rim - capHeight * 0.12)} ${fmt(topX + capWidth * 0.1)} ${fmt(rim - capHeight * 0.12)}Z" fill="${colors.capDark}" opacity=".55"/>` +
      `<ellipse cx="${fmt(topX - capWidth * 0.16)}" cy="${fmt(rim - capHeight * 0.7)}" rx="${fmt(capWidth * 0.13)}" ry="${fmt(capHeight * 0.16)}" fill="${colors.highlight}" opacity=".55" ` +
      `transform="rotate(-20 ${fmt(topX - capWidth * 0.16)} ${fmt(rim - capHeight * 0.7)})"/>`,
  );
  if (spots) {
    const random = createRandom(Math.round(x * 7 + baseY));
    for (let index = 0; index < 4; index++) {
      const spotX = topX + random.uniform(-0.3, 0.3) * capWidth;
      const spotY = rim - capHeight * random.uniform(0.35, 0.85);
      parts.push(`<circle cx="${fmt(spotX)}" cy="${fmt(spotY)}" r="${fmt(capWidth * random.uniform(0.03, 0.05))}" fill="${colors.highlight}" opacity=".85"/>`);
    }
  }
  return parts.join("");
}

/** A mushroom past its time: tipped over, cap on the ground. */
export function fallenCap(x: number, y: number, width: number, colors: MushroomColors, angle = 70): string {
  return `<g transform="rotate(${angle} ${fmt(x)} ${fmt(y)})">${mushroom(x, y, width * 0.9, width, colors, { openness: 0.9 })}</g>`;
}

// ---------- butterflies ----------

export type WingColors = { wing: string; wingDark: string; edge: string; body: string };

/** Four wings around a slim body. spread below 1 foreshortens the wings, as
 * in flight. The class lets the stylesheet make it flutter. */
export function butterfly(x: number, y: number, scale: number, colors: WingColors, { angle = 0, spread = 1, opacity = 1 } = {}): string {
  const upper = `M0 0 C${fmt(-6 * spread)} -14 ${fmt(-24 * spread)} -22 ${fmt(-28 * spread)} -14 C${fmt(-32 * spread)} -6 ${fmt(-18 * spread)} 0 0 2Z`;
  const lower = `M0 2 C${fmt(-14 * spread)} 4 ${fmt(-22 * spread)} 12 ${fmt(-17 * spread)} 18 C${fmt(-12 * spread)} 22 ${fmt(-4 * spread)} 12 0 4Z`;
  const wing =
    `<path d="${upper}" fill="${colors.wing}"/><path d="${lower}" fill="${colors.wingDark}"/>` +
    `<path d="M${fmt(-27 * spread)} -14 C${fmt(-24 * spread)} -19 ${fmt(-14 * spread)} -18 ${fmt(-8 * spread)} -12" fill="none" stroke="${colors.edge}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<circle cx="${fmt(-22 * spread)}" cy="-12" r="1.6" fill="${colors.edge}"/><circle cx="${fmt(-14 * spread)}" cy="13" r="1.3" fill="${colors.edge}"/>`;
  return (
    `<g transform="translate(${fmt(x)},${fmt(y)}) rotate(${fmt(angle)}) scale(${fmt(scale)})" opacity="${opacity}">` +
    `<g class="scene-wing">${wing}</g><g transform="scale(-1,1)"><g class="scene-wing">${wing}</g></g>` +
    `<ellipse cx="0" cy="3" rx="1.6" ry="9" fill="${colors.body}"/>` +
    `<path d="M0 -5 Q-3 -12 -6 -15 M0 -5 Q3 -12 6 -15" fill="none" stroke="${colors.body}" stroke-width=".9"/></g>`
  );
}

export type ShellColors = { thread: string; shell: string; shine: string; gold: string };

/** A chrysalis hanging from a thread. */
export function chrysalis(x: number, y: number, size: number, colors: ShellColors): string {
  return (
    `<path d="M${fmt(x)} ${fmt(y - size * 0.9)} V${fmt(y - size * 0.45)}" stroke="${colors.thread}" stroke-width="1"/>` +
    `<path d="M${fmt(x)} ${fmt(y - size * 0.45)} C${fmt(x + size * 0.32)} ${fmt(y - size * 0.3)} ${fmt(x + size * 0.3)} ${fmt(y + size * 0.35)} ${fmt(x)} ${fmt(y + size * 0.6)} ` +
    `C${fmt(x - size * 0.3)} ${fmt(y + size * 0.35)} ${fmt(x - size * 0.32)} ${fmt(y - size * 0.3)} ${fmt(x)} ${fmt(y - size * 0.45)}Z" fill="${colors.shell}"/>` +
    `<path d="M${fmt(x - size * 0.12)} ${fmt(y - size * 0.25)} C${fmt(x - size * 0.18)} ${fmt(y)} ${fmt(x - size * 0.1)} ${fmt(y + size * 0.3)} ${fmt(x)} ${fmt(y + size * 0.48)}" ` +
    `fill="none" stroke="${colors.shine}" stroke-width="1.4" opacity=".7"/>` +
    `<circle cx="${fmt(x + size * 0.06)}" cy="${fmt(y - size * 0.1)}" r="${fmt(size * 0.05)}" fill="${colors.gold}"/>`
  );
}

/** A foxglove: the flower the butterfly of an offer lands on. */
export function foxglove(x: number, baseY: number, height: number, color: string, colorDark: string, leaf: string): string {
  const parts = [
    `<path d="M${fmt(x)} ${fmt(baseY)} C${fmt(x + 4)} ${fmt(baseY - height * 0.5)} ${fmt(x - 4)} ${fmt(baseY - height * 0.8)} ${fmt(x + 2)} ${fmt(baseY - height)}" stroke="${leaf}" stroke-width="3" fill="none"/>`,
  ];
  for (let bell = 0; bell < 9; bell++) {
    const bellY = baseY - height * (0.32 + bell * 0.075);
    const side = bell % 2 ? -1 : 1;
    const size = 15 - bell * 1.1;
    const bellX = x + side * 6;
    parts.push(
      `<path d="M${fmt(x)} ${fmt(bellY)} C${fmt(bellX + side * size)} ${fmt(bellY - 2)} ${fmt(bellX + side * size * 1.1)} ${fmt(bellY + size * 0.9)} ${fmt(bellX + side * size * 0.4)} ${fmt(bellY + size)} ` +
        `C${fmt(bellX)} ${fmt(bellY + size * 0.9)} ${fmt(x)} ${fmt(bellY + 4)} ${fmt(x)} ${fmt(bellY)}Z" fill="${bell % 3 ? color : colorDark}"/>`,
      `<circle cx="${fmt(bellX + side * size * 0.45)}" cy="${fmt(bellY + size * 0.62)}" r="1.4" fill="#fff" opacity=".8"/>`,
    );
  }
  for (const side of [-1, 1]) {
    parts.push(
      `<path d="M${fmt(x)} ${fmt(baseY - 6)} C${fmt(x + side * 30)} ${fmt(baseY - 34)} ${fmt(x + side * 52)} ${fmt(baseY - 26)} ${fmt(x + side * 58)} ${fmt(baseY - 12)} ` +
        `C${fmt(x + side * 34)} ${fmt(baseY - 8)} ${fmt(x + side * 14)} ${fmt(baseY - 2)} ${fmt(x)} ${fmt(baseY - 6)}Z" fill="${leaf}"/>`,
    );
  }
  return parts.join("");
}
