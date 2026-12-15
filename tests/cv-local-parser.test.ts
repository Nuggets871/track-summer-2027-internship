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
    });
  });

  it("keeps one mission per bullet, and a bullet that wraps in one piece", () => {
    const result = parseCvWithRules(`
Expériences
Analyste financière | Nova Capital
09/2024 - 03/2025
• Construction du modèle de valorisation de trois PME
industrielles du portefeuille.
• Préparation du reporting mensuel.
`);
    expect(result.experiences[0].missions).toEqual([
      "Construction du modèle de valorisation de trois PME industrielles du portefeuille.",
      "Préparation du reporting mensuel.",
    ]);
  });

  it("files volunteering and student life as personal experiences, with their setting", () => {
    const result = parseCvWithRules(`
Expériences
Stagiaire marketing | Nova
2024 - 2025
• Suivi des campagnes.

Bénévolat
Bénévole | Restos du cœur
2023 - 2024
• Coordination d'une équipe de 8 bénévoles.

Vie associative
Trésorière | Bureau des sports
2022 - 2023
• Gestion d'un budget de 12 000 €.
`);
    expect(result.experiences.map((entry) => entry.title)).toEqual(["Stagiaire marketing"]);
    expect(result.projects).toEqual([
      expect.objectContaining({ name: "Restos du cœur", organization: "Bénévolat", highlights: ["Coordination d'une équipe de 8 bénévoles."] }),
      expect.objectContaining({ name: "Trésorière - Bureau des sports", organization: "Association", startDate: "2022", endDate: "2023" }),
    ]);
  });

  it("puts a language certificate and its score on the language it proves", () => {
    const result = parseCvWithRules(`
Langues
Anglais : courant (TOEIC 945)
Espagnol : intermédiaire, DELE B1
`);
    expect(result.languages).toEqual([
      { language: "Anglais", level: "FLUENT", certifications: [{ name: "TOEIC", score: "945" }] },
      { language: "Espagnol", level: "INTERMEDIATE", certifications: [{ name: "DELE", score: "B1" }] },
    ]);
  });

  it("reads the web profiles of the header, not an email's domain", () => {
    const result = parseCvWithRules(`
Camille Moreau
camille.moreau@ecole.fr · linkedin.com/in/camille-moreau · github.com/cmoreau/portfolio · camillemoreau.fr
`);
    expect(result.linkedinUrl).toBe("https://linkedin.com/in/camille-moreau");
    expect(result.githubUrl).toBe("https://github.com/cmoreau");
    expect(result.portfolioUrl).toBe("https://camillemoreau.fr");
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
        missions: ["Création d'une interface React pour 2 000 utilisateurs.", "Mise en place de tests automatisés."],
      },
    ]);
    expect(result.educationLevel).toBe("MASTER");
    expect(result.graduationYear).toBe(2026);
    expect(result.yearsOfExperience).toBe(1);
    expect(result.educationHistory).toEqual([
      { degree: "Master informatique", institution: "INSA Lyon", startDate: "2021", endDate: "2026", highlights: [], level: "MASTER" },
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
      // Still going on: an empty end, as in the profile form.
      endDate: null,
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
    expect(result.experiences[0].missions).toEqual(["Développement d'un outil de suivi."]);
    expect(result.experiences[1].title).toBe("Ingénieure data");
    expect(result.experiences[1].company).toBe("Atelier B");
    expect(result.experiences[1].missions).toEqual(["Création de pipelines SQL."]);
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
        organization: null,
        startDate: null,
        endDate: null,
        highlights: ["Application de visualisation des pistes cyclables avec React et PostgreSQL"],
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
    ["2022 to Present", "2022", null],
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

describe("headline", () => {
  it("skips a contact line under the name", () => {
    const parsed = parseCvWithRules(
      ["Camille Martin", "Lyon · 06 12 34 56 78 · linkedin.com/in/camille-martin", "Étudiante en Master Finance", "", "COMPÉTENCES", "Excel"].join("\n"),
    );
    expect(parsed.headline).toBe("Étudiante en Master Finance");
  });
});

describe("rules tuned on real CVs", () => {
  it("drops the frame lines before bulleted missions", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Expérience professionnelle",
      "Hôte de caisse",
      "Supermarché Central | Lyon (69)",
      "juillet 2023 - août 2023",
      "Job d'été",
      "Missions principales :",
      "• Accueil et relation client : accueil des clients et orientation.",
      "• Encaissement et clôture de caisse en fin de journée.",
    ].join("\n"));
    expect(parsed.experiences[0].missions).toEqual([
      "Accueil et relation client : accueil des clients et orientation.",
      "Encaissement et clôture de caisse en fin de journée.",
    ]);
  });

  it("keeps brand names written in camel case", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "EXPERIENCE",
      "Developer - Acme Jan 2024 - Present",
      "• Orchestrated DocuSign and JeSignExpert webhooks over WebSocket.",
    ].join("\n"));
    expect(parsed.experiences[0].missions[0]).toBe("Orchestrated DocuSign and JeSignExpert webhooks over WebSocket.");
  });

  it("reads a project heading's address, setting and closing stack", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "PROJECTS",
      "Grade Board - grades.example.com Personal Project",
      "• Built a grade dashboard that sends email (SMTP)",
      "and chat notifications for each new grade.",
      "Angular · Node.js · Prisma · MapLibre GL JS",
    ].join("\n"));
    expect(parsed.projects).toEqual([
      expect.objectContaining({
        name: "Grade Board",
        organization: "Projet personnel",
        url: "https://grades.example.com",
        highlights: ["Built a grade dashboard that sends email (SMTP) and chat notifications for each new grade."],
        technologies: expect.arrayContaining(["Angular", "Node.js", "Prisma", "MapLibre GL JS"]),
      }),
    ]);
  });

  it("turns roles in an association listed among jobs into one personal experience", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Expériences professionnelles",
      "Club Photo (Association des Jeunes) - Lyon (69) :",
      "2020-2022 : Membre du conseil d'administration",
      "2017-2022 : Participation à des projets autour de la photographie",
      "Boulangerie Dupont - Lyon (69) :",
      "Été 2023 : Vendeur",
    ].join("\n"));
    expect(parsed.experiences.map((entry) => entry.title)).toEqual(["Vendeur"]);
    expect(parsed.projects).toEqual([
      expect.objectContaining({
        name: "Club Photo (Association des Jeunes)",
        organization: "Association",
        startDate: "2017",
        endDate: "2022",
        highlights: ["Membre du conseil d'administration (2020-2022)", "Participation à des projets autour de la photographie"],
      }),
    ]);
  });

  it("names a volunteering after the event, not the word for volunteering", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Expériences personnelles",
      "Festival des Arts - Lyon (69) :",
      "30 Mai 2026 : Bénévolat, accueil du public et distribution de flyers",
    ].join("\n"));
    expect(parsed.projects[0]).toMatchObject({ name: "Festival des Arts", organization: "Bénévolat", highlights: ["Accueil du public et distribution de flyers"] });
  });

  it("finds the town at the end of a postal address", () => {
    const parsed = parseCvWithRules(["Alex Martin", "alex@example.com", "12 Route des Champs, 42260 Bussy-Albieux"].join("\n"));
    expect(parsed.location).toBe("Bussy-Albieux");
  });

  it("does not file a language line from a two-column layout as a mission", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Expériences professionnelles",
      "Acme - Lyon (69) :",
      "Septembre 2025 : Alternant qualité, suivi des contrôles",
      "Français : langue maternelle | Anglais : B2/C1",
    ].join("\n"));
    expect(parsed.experiences[0].missions.join(" ")).not.toMatch(/Anglais/);
    expect(parsed.languages.map((entry) => entry.language)).toEqual(["Français", "Anglais"]);
  });

  it("reads a heading set on two lines", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "EDUCATION",
      "Bachelor of Technology in Computer Science From Sept. 2022 to July 2025",
      "Université de Lyon, Lyon, France",
      "SELECTED",
      "PROJECTS",
      "Quiz App: Development of a flashcard platform.",
    ].join("\n"));
    expect(parsed.educationHistory[0].highlights).toEqual([]);
    expect(parsed.projects.map((project) => project.name)).toEqual(["Quiz App"]);
  });

  it("leaves the headline empty rather than borrowing a degree", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Formation",
      "Master Finance - IAE Lyon",
      "2024 - 2026",
    ].join("\n"));
    expect(parsed.headline).toBeNull();
  });

  it("takes the level a diploma states", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Formation",
      "École d'ingénieur, Biomatériaux (Niveau Licence)",
      "École Exemple | Grenoble",
      "septembre 2025 - mars 2026",
    ].join("\n"));
    expect(parsed.educationHistory[0].level).toBe("BACHELOR");
  });

  it("reads the skills of a category line, and none from prose", () => {
    const parsed = parseCvWithRules([
      "Alex Martin", "alex@example.com", "",
      "Building a SaaS platform for law firms and accounting firms.",
      "EXPERIENCE",
      "Developer - Acme Jan 2024 - Present",
      "• Deployed with Docker and continuous deployment via GitHub Actions.",
      "SKILLS",
      "• Backend: Node.js, Fastify, REST APIs, transactions &",
      "concurrency",
    ].join("\n"));
    expect(parsed.skills).toEqual(expect.arrayContaining(["Fastify", "GitHub Actions", "Transactions & concurrency"]));
    expect(parsed.skills).not.toContain("Comptabilité");
    expect(parsed.skills).not.toContain("GitHub");
  });
});
