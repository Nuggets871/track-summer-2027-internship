import { describe, expect, it } from "vitest";
import { deducedSkills } from "@/lib/cv-deduced-skills";
import { parseCvWithRules } from "@/lib/cv-local-parser";
import { normalizeSkillList } from "@/lib/skill-normalization";

describe("deducedSkills", () => {
  it("reads the skills a mission shows without naming them", () => {
    expect(deducedSkills("Rédaction d'un rétroplanning et d'un RACI, introduction au diagramme de Gantt")).toEqual(["Gestion de projet"]);
    expect(deducedSkills("Analyse des gaspillages de matières puis recherche d'actions correctives")).toEqual(["Amélioration continue"]);
    expect(deducedSkills("Accueil des clients, encaissement et clôture de caisse")).toEqual(["Relation client", "Gestion de caisse"]);
    expect(deducedSkills("Added automated and regression tests to keep features stable during refactors")).toEqual(["Tests automatisés", "Refactoring"]);
  });

  it("needs a precise clue, not a word that means something else", () => {
    expect(deducedSkills("Aide ponctuelle à la mise en rayon du point de vente")).toEqual([]);
    expect(deducedSkills("Comparing player inventory against actual costs")).toEqual([]);
    expect(deducedSkills("Curieuse, patiente, créative, rigoureuse")).toEqual([]);
  });

  it("adds them after the skills the CV writes", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Expérience professionnelle",
      "Alternant gestion de projet",
      "Acme | Lyon (69)",
      "septembre 2025 - mars 2026",
      "• Rédaction d'un rétroplanning et d'un RACI, organisation de réunions",
      "Compétences",
      "Excel, SolidWorks",
    ].join("\n"));
    expect(parsed.skills).toEqual(["Excel", "SolidWorks", "Gestion de projet"]);
  });

  it("names a deduced skill the way the model and the offers spell it", () => {
    expect(normalizeSkillList(["Responsive design", "Design responsive", "Création de tableaux de bord", "Tableaux de bord"])).toEqual(["Responsive design", "Tableaux de bord"]);
  });
});
