import { describe, expect, it } from "vitest";
import { readEducations, readExperiences, readProjects, splitIntoItems, toExperience } from "@/lib/profile-entries";

describe("splitIntoItems", () => {
  it("reads one item per line, without bullet marks or numbering", () => {
    expect(splitIntoItems("• Analyser les ventes\n- Construire un tableau de bord\r\n2. Présenter au comité\n\n")).toEqual([
      "Analyser les ventes",
      "Construire un tableau de bord",
      "Présenter au comité",
    ]);
  });

  it("keeps a number that is part of the text", () => {
    expect(splitIntoItems("12 000 € de budget géré")).toEqual(["12 000 € de budget géré"]);
  });
});

describe("stored entries", () => {
  it("turns the old description paragraph into missions", () => {
    const [experience] = readExperiences(
      JSON.stringify([{ title: "Stagiaire", company: "Atos", startDate: "2025-06", endDate: null, description: "Ligne une\nLigne deux" }]),
    );
    expect(experience.missions).toEqual(["Ligne une", "Ligne deux"]);
    expect(experience).not.toHaveProperty("description");
  });

  it("reads the new shape as it is", () => {
    const [study] = readEducations(JSON.stringify([{ institution: "INSA", degree: "Master", startDate: null, endDate: null, highlights: ["Option IA"] }]));
    expect(study.highlights).toEqual(["Option IA"]);
  });

  it("gives an old project the fields a personal experience has", () => {
    const [project] = readProjects(JSON.stringify([{ name: "Carte", description: "Une carte des stages", technologies: ["Next.js"], url: null, repositoryUrl: null }]));
    expect(project).toEqual({
      name: "Carte",
      organization: null,
      startDate: null,
      endDate: null,
      highlights: ["Une carte des stages"],
      technologies: ["Next.js"],
      url: null,
      repositoryUrl: null,
    });
  });

  it("survives a broken column", () => {
    expect(readExperiences("not json")).toEqual([]);
    expect(readExperiences(JSON.stringify([null, 3, { title: "Ok", company: "" }]))).toHaveLength(1);
    expect(toExperience("text")).toBeNull();
  });
});
