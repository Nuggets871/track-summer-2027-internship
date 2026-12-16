import { describe, expect, it } from "vitest";
import { mergeParsedCvData, type ParsedCvData } from "@/lib/cv-parsed-data";

const empty: ParsedCvData = {
  firstName: null,
  lastName: null,
  email: null,
  phone: null,
  location: null,
  headline: null,
  summary: null,
  linkedinUrl: null,
  githubUrl: null,
  portfolioUrl: null,
  educationLevel: null,
  fieldOfStudy: null,
  graduationYear: null,
  yearsOfExperience: null,
  skills: [],
  languages: [],
  experiences: [],
  educationHistory: [],
  projects: [],
};

describe("mergeParsedCvData", () => {
  it("uses the AI result when there was no local draft", () => {
    const ai = { ...empty, firstName: "Camille" };
    expect(mergeParsedCvData(null, ai)).toBe(ai);
  });

  it("prefers a structured AI value but retains a local value when AI omitted it", () => {
    const local = { ...empty, firstName: "Camille", headline: "Développeuse", graduationYear: 2027 };
    const ai = { ...empty, firstName: "Camille-Marie", headline: null };
    const merged = mergeParsedCvData(local, ai);
    expect(merged.firstName).toBe("Camille-Marie");
    expect(merged.headline).toBe("Développeuse");
    expect(merged.graduationYear).toBe(2027);
  });

  it("unions explicit skills without duplicates, preferring AI order", () => {
    const merged = mergeParsedCvData(
      { ...empty, skills: ["Python", "SQL"] },
      { ...empty, skills: ["React", "Python"] },
    );
    expect(merged.skills).toEqual(["React", "Python", "SQL"]);
  });

  it("merges languages by name and keeps the AI's more detailed level", () => {
    const merged = mergeParsedCvData(
      { ...empty, languages: [{ language: "Francais", level: "NATIVE" }, { language: "Anglais", level: "INTERMEDIATE" }] },
      { ...empty, languages: [{ language: "Français", level: "NATIVE" }, { language: "Anglais", level: "FLUENT" }] },
    );
    expect(merged.languages).toEqual([
      { language: "Français", level: "NATIVE" },
      { language: "Anglais", level: "FLUENT" },
    ]);
  });

  it("uses local entries when AI returned no structured list", () => {
    const experience = { title: "Stage", company: "Acme", startDate: "2025", endDate: null, missions: [] };
    const merged = mergeParsedCvData({ ...empty, experiences: [experience] }, empty);
    expect(merged.experiences).toEqual([experience]);
  });

  it("enriches a matching local entry and retains unmatched local entries", () => {
    const first = { title: "Stagiaire data", company: "Acme", startDate: "2024-06", endDate: "2024-08", missions: [] };
    const second = { title: "Développeuse web", company: "Atelier", startDate: "2023", endDate: "2024", missions: [] };
    const aiFirst = { ...first, missions: ["Pipelines d'ingestion sur Airflow."] };
    const merged = mergeParsedCvData(
      { ...empty, experiences: [first, second] },
      { ...empty, experiences: [aiFirst] },
    );
    expect(merged.experiences).toEqual([aiFirst, second]);
  });
});
