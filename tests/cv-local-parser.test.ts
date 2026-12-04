import { describe, expect, it } from "vitest";
import { parseCvWithRules } from "@/lib/cv-local-parser";
import { normalizeSkillList } from "@/lib/skill-normalization";

describe("parseCvWithRules", () => {
  it("returns a complete empty shape for no text", () => {
    expect(parseCvWithRules("")).toEqual({
      firstName: null,
      lastName: null,
      email: null,
      phone: null,
      location: null,
      headline: null,
      summary: null,
      educationLevel: null,
      fieldOfStudy: null,
      graduationYear: null,
      yearsOfExperience: null,
      skills: [],
      languages: [],
      experiences: [],
      educationHistory: [],
      projects: [],
    });
  });

  it("reads contact and headline patterns from a French CV header", () => {
    const result = parseCvWithRules(`
Camille Moreau
Élève-ingénieure en informatique
camille.moreau@example.fr
+33 6 12 34 56 78
Ville : Lyon, France

EXPÉRIENCES PROFESSIONNELLES
`);

    expect(result.firstName).toBe("Camille");
    expect(result.lastName).toBe("Moreau");
    expect(result.email).toBe("camille.moreau@example.fr");
    expect(result.phone).toContain("+33");
    expect(result.location).toBe("Lyon, France");
    expect(result.headline).toBe("Élève-ingénieure en informatique");
  });

  it("understands headings and dates in a French CV", () => {
    const result = parseCvWithRules(`
Alex Martin
Développeur junior
alex@example.com

EXPÉRIENCES PROFESSIONNELLES
Développeur web | Studio Irido
09/2023 - 06/2025
• Création d'une interface React pour 2 000 utilisateurs.
• Mise en place de tests automatisés.

FORMATION
Master informatique | INSA Lyon
2021 - 2026

COMPÉTENCES
TypeScript, React, Node.js, SQL

LANGUES
Français langue maternelle
Anglais C1

À PROPOS
Je cherche un stage en développement logiciel.
`);

    expect(result.firstName).toBe("Alex");
    expect(result.headline).toBe("Développeur junior");
    expect(result.experiences).toEqual([
      {
        title: "Développeur web",
        company: "Studio Irido",
        startDate: "2023-09",
        endDate: "2025-06",
        description: "Création d'une interface React pour 2 000 utilisateurs. Mise en place de tests automatisés.",
      },
    ]);
    expect(result.educationLevel).toBe("MASTER");
    expect(result.graduationYear).toBe(2026);
    expect(result.yearsOfExperience).toBe(1);
    expect(result.educationHistory).toEqual([
      { degree: "Master informatique", institution: "INSA Lyon", startDate: "2021", endDate: "2026", description: null },
    ]);
    expect(result.skills).toEqual(expect.arrayContaining(["TypeScript", "React", "Node.js", "SQL"]));
    expect(result.languages).toEqual([
      { language: "Français", level: "NATIVE" },
      { language: "Anglais", level: "ADVANCED" },
    ]);
    expect(result.summary).toBe("Je cherche un stage en développement logiciel.");
  });

  it("recognizes common English headings and month or year date ranges", () => {
    const result = parseCvWithRules(`
Jordan Lee
Data Analyst
jordan.lee@example.com

WORK EXPERIENCE
Data Analyst | Northwind
2022 - Present
- Built reports using Python and Power BI.

EDUCATION
Bachelor of Science | University of Leeds
09/2019 - 06/2022
`);

    expect(result.experiences).toHaveLength(1);
    expect(result.experiences[0]).toMatchObject({
      title: "Data Analyst",
      company: "Northwind",
      startDate: "2022",
      endDate: "Aujourd'hui",
    });
    expect(result.educationLevel).toBe("BACHELOR");
    expect(result.educationHistory[0]).toMatchObject({
      degree: "Bachelor of Science",
      institution: "University of Leeds",
      startDate: "2019-09",
      endDate: "2022-06",
    });
    expect(result.skills).toContain("Power BI");
  });

  it.each(["Professional Experience", "Work History", "Employment History", "Stages"])(
    "recognizes the experience heading %s",
    (heading) => {
      const result = parseCvWithRules(`${heading}\nAnalyste | Acme\n2023 - 2024`);
      expect(result.experiences).toHaveLength(1);
      expect(result.experiences[0].company).toBe("Acme");
    },
  );

  it.each(["Formation académique", "Parcours académique", "Education"])(
    "recognizes the education heading %s",
    (heading) => {
      const result = parseCvWithRules(`${heading}\nMaster informatique | INSA Lyon\n2022 - 2025`);
      expect(result.educationHistory).toHaveLength(1);
      expect(result.graduationYear).toBe(2025);
    },
  );

  it("keeps separate experience descriptions with their own entries", () => {
    const result = parseCvWithRules(`
Expériences
Développeuse | Atelier A
2023 - 2024
• Développement d'un outil de suivi.
Ingénieure data | Atelier B
2024 - 2025
• Création de pipelines SQL.
`);

    expect(result.experiences).toHaveLength(2);
    expect(result.experiences[0].title).toBe("Développeuse");
    expect(result.experiences[0].company).toBe("Atelier A");
    expect(result.experiences[0].description).toContain("outil de suivi");
    expect(result.experiences[0].description).not.toContain("pipelines");
    expect(result.experiences[1].title).toBe("Ingénieure data");
    expect(result.experiences[1].company).toBe("Atelier B");
    expect(result.experiences[1].description).toContain("pipelines SQL");
  });

  it("counts overlapping experience periods as whole years", () => {
    // 24 months plus 12 months with 7 months overlapping: 29 months, not 3
    // years, and never a decimal that the Int profile column would reject.
    const result = parseCvWithRules(`
Expériences
Développeuse | Atelier A
01/2022 - 12/2023
Ingénieure data | Atelier B
06/2023 - 05/2024
`);

    expect(result.experiences).toHaveLength(2);
    expect(result.yearsOfExperience).toBe(2);
  });

  it("does not take years from work dates as the graduation year", () => {
    const result = parseCvWithRules(`
Expériences professionnelles
Développeuse | Atelier
2022 - 2025
Formation
Licence informatique | Université de Lille
2019 - 2022
`);

    expect(result.graduationYear).toBe(2022);
    expect(result.educationLevel).toBe("BACHELOR");
  });

  it("does not call every mention of English a language skill without a language section", () => {
    const result = parseCvWithRules(`
Camille Moreau
Élève-ingénieure
Expériences
Projet en anglais pour un client international.
`);

    expect(result.languages).toEqual([]);
  });

  it("does not invent a language level when a CV lists only the language", () => {
    const result = parseCvWithRules(`
Langues
Anglais
Français langue maternelle
`);

    expect(result.languages).toEqual([{ language: "Français", level: "NATIVE" }]);
  });

  it("does not confuse a year range with a telephone number", () => {
    const result = parseCvWithRules(`
Camille Moreau
Formation
Master | INSA
2022 - 2026
`);
    expect(result.phone).toBeNull();
  });

  it("reads explicit projects without treating ordinary prose as a project", () => {
    const result = parseCvWithRules(`
Projets
Carte vélo : Application de visualisation des pistes cyclables avec React et PostgreSQL
Un paragraphe de description ordinaire sans séparateur explicite
`);
    expect(result.projects).toEqual([
      {
        name: "Carte vélo",
        description: "Application de visualisation des pistes cyclables avec React et PostgreSQL",
        technologies: ["React", "PostgreSQL"],
        url: null,
        repositoryUrl: null,
      },
    ]);
  });

  it("normalizes skills, keeps custom items from the skills heading, and avoids partial matches", () => {
    const result = parseCvWithRules(`
Compétences
ReactJS, SQL, Excel, Notion
`);
    expect(result.skills).toEqual(expect.arrayContaining(["React", "SQL", "Excel", "Notion"]));
    expect(result.skills).not.toContain("R");
  });

  it("recognizes precise skill aliases in an experience without matching substrings", () => {
    const result = parseCvWithRules(`Expériences\nDéveloppeuse chez Acme. J'utilise ReactJS, Node et PostgreSQL.`);
    expect(result.skills).toEqual(expect.arrayContaining(["React", "Node.js", "PostgreSQL"]));
    expect(result.skills).not.toContain("Java");
  });

  it("keeps a single-letter language only when it is explicitly listed as a skill", () => {
    expect(parseCvWithRules("Expérience\nJ'ai réalisé des rapports.").skills).not.toContain("R");
    expect(parseCvWithRules("Compétences\nC, R, Python").skills).toEqual(expect.arrayContaining(["C", "R", "Python"]));
  });

  it("does not interpret ordinary prose as Microsoft Word experience", () => {
    expect(parseCvWithRules("À propos\nJ'aime travailler avec le mot écrit.").skills).not.toContain("Word");
    expect(parseCvWithRules("Compétences\nWord, Excel").skills).toEqual(expect.arrayContaining(["Word", "Excel"]));
  });

  it("extracts a field of study only from an explicit degree or specialization", () => {
    expect(parseCvWithRules("Formation\nMaster informatique | INSA Lyon").fieldOfStudy).toBe("informatique");
    expect(parseCvWithRules("Formation\nMaster | INSA Lyon\nSpécialité : data science").fieldOfStudy).toBe("data science");
    expect(parseCvWithRules("À propos\nPassionnée par l'informatique").fieldOfStudy).toBeNull();
  });

  it("recognizes common degree levels without guessing from a job description", () => {
    expect(parseCvWithRules("Formation\nBTS Gestion | Lycée A").educationLevel).toBe("ASSOCIATE");
    expect(parseCvWithRules("Expériences\nExigence: Master ou équivalent").educationLevel).toBeNull();
    expect(parseCvWithRules("Formation\nDoctorat en biologie | Université").educationLevel).toBe("PHD");
  });

  it.each([
    ["Baccalauréat général | Lycée Victor Hugo", "HIGH_SCHOOL"],
    ["BTS Comptabilité | Lycée A", "ASSOCIATE"],
    ["Licence informatique | Université B", "BACHELOR"],
    ["MBA Finance | École C", "MASTER"],
    ["PhD in Physics | University D", "PHD"],
  ])("maps the written degree %s to %s", (entry, expected) => {
    expect(parseCvWithRules(`Formation\n${entry}`).educationLevel).toBe(expected);
  });

  it.each([
    ["Anglais langue maternelle", "Anglais", "NATIVE"],
    ["Anglais bilingue", "Anglais", "FLUENT"],
    ["English C1", "Anglais", "ADVANCED"],
    ["Allemand B2", "Allemand", "INTERMEDIATE"],
    ["Espagnol A2", "Espagnol", "BASIC"],
  ])("maps an explicit language level: %s", (line, language, level) => {
    expect(parseCvWithRules(`Langues\n${line}`).languages).toContainEqual({ language, level });
  });

  it.each([
    ["03/2024 - 09/2024", "2024-03", "2024-09"],
    ["2023 à 2025", "2023", "2025"],
    ["2022 to Present", "2022", "Aujourd'hui"],
    ["09.2021 → 06.2023", "2021-09", "2023-06"],
  ])("normalizes experience dates in %s", (range, startDate, endDate) => {
    const result = parseCvWithRules(`Expérience\nData analyst | Acme\n${range}`);
    expect(result.experiences[0]).toMatchObject({ startDate, endDate });
  });

  it.each([
    ["reactjs", "React"],
    ["node", "Node.js"],
    ["postgres", "PostgreSQL"],
    ["k8s", "Kubernetes"],
    ["powerbi", "Power BI"],
    ["js", "JavaScript"],
    ["excel", "Excel"],
    ["powerpoint", "PowerPoint"],
  ])("canonicalizes the known skill alias %s", (alias, canonical) => {
    expect(normalizeSkillList([alias])).toEqual([canonical]);
  });

  it.each([
    "Création d'une application pour les étudiants.",
    "Coordonnées disponibles sur demande.",
    "Diplômée en économie et gestion.",
    "Expériences professionnelles et projets personnels.",
    "Le poste requiert un Master et un anglais courant.",
  ])("does not invent structured experience or education from free prose: %s", (text) => {
    const result = parseCvWithRules(text);
    expect(result.experiences).toEqual([]);
    expect(result.educationHistory).toEqual([]);
    expect(result.educationLevel).toBeNull();
  });

  it("caps very large input and line counts", () => {
    const result = parseCvWithRules(`Camille Moreau\n${"formation sans séparateur ".repeat(5_000)}`);
    expect(result.firstName).toBe("Camille");
    expect(result.lastName).toBe("Moreau");
    expect(result.experiences).toHaveLength(0);
  });

  it("does not scan lines beyond the configured line cap", () => {
    const lines = ["Camille Moreau", ...Array.from({ length: 3_050 }, (_, i) => `Ligne de CV ${i}`), "Formation", "Master | INSA", "2025"];
    expect(parseCvWithRules(lines.join("\n")).educationHistory).toEqual([]);
  });

  it("bounds a very long profile summary instead of growing the form indefinitely", () => {
    const result = parseCvWithRules(`À propos\n${"Je cherche un stage. ".repeat(300)}`);
    expect(result.summary?.length).toBeLessThanOrEqual(1_200);
    expect(result.summary).toMatch(/…$/);
  });
});
