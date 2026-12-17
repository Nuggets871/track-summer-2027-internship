import { describe, expect, it } from "vitest";
import { sanitizeTemplateChanges } from "@/lib/ai/prompts/cv-template";

/**
 * The AI's answer for a Word CV model: only changes to lines that exist are
 * kept, with clean words, and a line it sends back unchanged is not counted.
 */
const paragraphs = [
  { id: 1, segments: ["Camille Test"] },
  { id: 2, segments: ["Assistante marketing", " - Dupain", "2025"] },
  { id: 3, segments: ["Gestion des réseaux sociaux"] },
];

describe("Word CV model answer", () => {
  it("keeps valid changes and removals of existing lines", () => {
    const changes = sanitizeTemplateChanges(
      {
        paragraphs: [
          { id: 2, segments: ["Chargée de marketing", " - Dupain", "2025"] },
          { id: 3, remove: true },
          { id: 9, segments: ["ligne inventée"] },
          { id: 1, segments: [42] },
          "oops",
        ],
      },
      paragraphs,
    );
    expect([...changes.entries()]).toEqual([
      [2, ["Chargée de marketing", " - Dupain", "2025"]],
      [3, null],
    ]);
  });

  it("replaces long dashes and line breaks, and skips a line sent back as is", () => {
    const changes = sanitizeTemplateChanges(
      { paragraphs: [{ id: 3, segments: ["Réseaux sociaux — Instagram\net TikTok"] }, { id: 1, segments: ["Camille Test"] }] },
      paragraphs,
    );
    expect([...changes.entries()]).toEqual([[3, ["Réseaux sociaux - Instagram et TikTok"]]]);
  });

  it("returns nothing for an answer without paragraphs", () => {
    expect(sanitizeTemplateChanges({ text: "bonjour" }, paragraphs).size).toBe(0);
  });
});
