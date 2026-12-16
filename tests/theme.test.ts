import { describe, expect, it } from "vitest";
import { DEFAULT_MODE, DEFAULT_PALETTE, resolveMode, resolvePalette, THEME_PALETTES } from "@/lib/theme";

describe("theme palettes", () => {
  it("offers 8 distinct colours, the app's own first", () => {
    expect(THEME_PALETTES).toHaveLength(8);
    expect(new Set(THEME_PALETTES.map((p) => p.id)).size).toBe(8);
    expect(THEME_PALETTES[0].id).toBe(DEFAULT_PALETTE);
  });

  it("gives every palette a light and a dark primary to paint its swatch with", () => {
    for (const palette of THEME_PALETTES) {
      expect(palette.swatch.light).toMatch(/^oklch\(/);
      expect(palette.swatch.dark).toMatch(/^oklch\(/);
    }
  });

  it("falls back on the default for an unknown or missing palette", () => {
    expect(resolvePalette("violet")).toBe("violet");
    expect(resolvePalette("neon")).toBe(DEFAULT_PALETTE);
    expect(resolvePalette(null)).toBe(DEFAULT_PALETTE);
  });

  it("falls back on the default mode for a value it cannot resolve", () => {
    expect(resolveMode("dark")).toBe("dark");
    expect(resolveMode("light")).toBe("light");
    expect(resolveMode("system")).toBe("system");
    expect(resolveMode(undefined)).toBe(DEFAULT_MODE);
    expect(resolveMode("solarized")).toBe(DEFAULT_MODE);
  });
});
