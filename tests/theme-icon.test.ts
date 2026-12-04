import { describe, expect, it } from "vitest";
import { iconColor } from "@/lib/theme-icon";
import { THEME_PALETTES } from "@/lib/theme";

describe("iconColor", () => {
  it("gives every palette its own colour", () => {
    const colors = THEME_PALETTES.map((p) => iconColor(p.id));
    expect(new Set(colors).size).toBe(THEME_PALETTES.length);
  });

  it("returns a flat hex the image generator and the browser both accept", () => {
    for (const palette of THEME_PALETTES) {
      expect(iconColor(palette.id)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("falls back on the app's rose for nothing, an unknown palette, or the old stored null", () => {
    const rose = iconColor("rose");
    expect(iconColor(null)).toBe(rose);
    expect(iconColor(undefined)).toBe(rose);
    expect(iconColor("neon")).toBe(rose);
  });

  it("keeps amber dark enough for white text, since it is the lightest hue", () => {
    // Relative luminance below the mid-point: a pale gold would swallow the
    // white compass.
    const [, r, g, b] = /#(..)(..)(..)/.exec(iconColor("ambre"))!.map((v, i) => (i ? parseInt(v, 16) / 255 : 0));
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    expect(luminance).toBeLessThan(0.5);
  });
});
