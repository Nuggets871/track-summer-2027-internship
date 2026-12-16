/**
 * What the tab icon is painted with.
 *
 * The favicon follows the palette like the rest of the app: a pink app with a
 * blue tab icon would read as two different products. The mode does not come
 * into it (a tab strip is neither light nor dark), so the icon uses the
 * palette's light-mode primary, the one the solid buttons wear.
 *
 * No server import here: the picker, a client component, repaints the tab
 * icon with `iconColor` too.
 */

/** Light-mode lightness and chroma of each palette, as globals.css sets them. */
const TONES: Record<string, { l: number; c: number; hue: number }> = {
  rose: { l: 0.63, c: 0.21, hue: 350 },
  violet: { l: 0.58, c: 0.22, hue: 295 },
  indigo: { l: 0.55, c: 0.18, hue: 265 },
  "océan": { l: 0.58, c: 0.15, hue: 235 },
  sauge: { l: 0.56, c: 0.13, hue: 165 },
  "forêt": { l: 0.54, c: 0.16, hue: 145 },
  ambre: { l: 0.6, c: 0.14, hue: 60 },
  corail: { l: 0.62, c: 0.19, hue: 30 },
};

/**
 * The primary of a palette, as a flat hex.
 *
 * The image generators the icon goes through are plain raster pipelines:
 * hex is the one colour form they all agree on.
 */
export function iconColor(palette: string | null | undefined): string {
  const tone = TONES[palette ?? ""] ?? TONES.rose;
  return oklchToHex(tone.l, tone.c, tone.hue);
}

/** OKLCH to sRGB hex, clamped into gamut: one icon does not need a colour
 * library behind it. */
function oklchToHex(l: number, c: number, hue: number): string {
  const h = (hue * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ ** 3;
  const m3 = m_ ** 3;
  const s3 = s_ ** 3;

  const linear = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];

  return (
    "#" +
    linear
      .map((v) => {
        const clamped = Math.min(1, Math.max(0, v));
        const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
        return Math.round(Math.min(1, Math.max(0, srgb)) * 255)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}
