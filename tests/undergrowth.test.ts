import { describe, expect, it } from "vitest";
import { undergrowth } from "@/lib/scenes/undergrowth";
import type { ForestAmbiance } from "@/lib/ambiance";

/**
 * The phone undergrowth of the forest ambiances: every piece draws something
 * valid, and two pieces on the same page never share a gradient or clip id.
 */
const AMBIANCES: ForestAmbiance[] = ["souche", "papillons", "cercle"];

describe("forest undergrowth", () => {
  it.each(AMBIANCES)("draws every piece of %s without broken numbers", (ambiance) => {
    const pieces = Object.entries(undergrowth(ambiance));
    expect(pieces.length).toBeGreaterThan(0);
    for (const [name, piece] of pieces) {
      expect(piece.markup.length, name).toBeGreaterThan(0);
      expect(piece.markup, name).not.toMatch(/NaN|undefined|Infinity/);
      expect(piece.viewBox.every(Number.isFinite), name).toBe(true);
      expect(piece.viewBox[2] > 0 && piece.viewBox[3] > 0, name).toBe(true);
    }
  });

  it.each(AMBIANCES)("gives each id of %s to a single element", (ambiance) => {
    const ids = Object.values(undergrowth(ambiance)).flatMap((piece) => [...piece.markup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
