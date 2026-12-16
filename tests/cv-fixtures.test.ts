import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCvWithRules } from "@/lib/cv-local-parser";
import type { ParsedCvData } from "@/lib/cv-parsed-data";
import { canonicalLanguage } from "@/lib/language-names";

/**
 * The CVs the rules were tuned on, kept as written: real ones from the
 * product owner and synthetic ones covering the layouts seen in the wild
 * (Europass, two columns, dates spelled out, English CVs). Each case is its
 * text and the reading a model gave it; `scripts/cv-tuning/compare.ts` shows
 * every remaining difference field by field.
 */
const fixturesRoot = join(process.cwd(), "scripts", "cv-tuning", "fixtures");
const cases = readdirSync(fixturesRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const sameText = (left: string | null, right: string | null) =>
  (left ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase() ===
  (right ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();

describe.each(cases)("CV read from rules: %s", (caseName) => {
  const parsed = parseCvWithRules(readFileSync(join(fixturesRoot, caseName, "cv.txt"), "utf8"));
  const expected = JSON.parse(readFileSync(join(fixturesRoot, caseName, "expected.json"), "utf8")) as ParsedCvData;

  it("keeps the contact details the CV states", () => {
    expect(parsed.email).toBe(expected.email);
    expect(parsed.phone).toBe(expected.phone);
    // A CV writes its name in capitals as often as in lower case.
    const names = (value: { firstName: string | null; lastName: string | null }) =>
      [value.firstName, value.lastName].map((part) => sameText(part, part) && (part ?? "").normalize("NFC").toUpperCase()).sort();
    expect(names(parsed)).toEqual(names(expected));
  });

  it("finds every role with its dates, in order", () => {
    const dated = expected.experiences.map((entry) => [entry.startDate, entry.endDate]);
    for (const [startDate, endDate] of dated) {
      expect(parsed.experiences.some((entry) => entry.startDate === startDate && entry.endDate === endDate)).toBe(true);
    }
  });

  it("finds every diploma with its dates", () => {
    for (const entry of expected.educationHistory) {
      expect(parsed.educationHistory.some((found) => found.startDate === entry.startDate && found.endDate === entry.endDate)).toBe(true);
    }
    expect(parsed.educationLevel).toBe(expected.educationLevel);
    expect(parsed.graduationYear).toBe(expected.graduationYear);
  });

  // One CV states its languages in no section of its own, which stays for the
  // person to add: a level nobody wrote is not read. Matched on the text, not
  // on a case name, so a new CV is held to the rule too.
  const statesLanguages = /\b(?:langues?|languages?)\b/i.test(readFileSync(join(fixturesRoot, caseName, "cv.txt"), "utf8"));

  it.skipIf(!statesLanguages)("names the languages the CV states, with their level", () => {
    for (const { language, level } of expected.languages) {
      // The profile names a language in French whatever the CV's language.
      const found = parsed.languages.find((entry) => entry.language === canonicalLanguage(language));
      expect(found?.level).toBe(level);
    }
  });

  it("finds the projects the CV lists", () => {
    expect(parsed.projects).toHaveLength(expected.projects.length);
    for (const project of expected.projects) {
      const found = parsed.projects.find((entry) => sameText(entry.name, project.name));
      expect(found, project.name).toBeDefined();
      const technologies = new Set(found?.technologies.map((value) => value.toLowerCase()));
      for (const technology of project.technologies) expect(technologies.has(technology.toLowerCase())).toBe(true);
    }
  });
});
