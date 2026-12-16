/**
 * Stable skill identities shared by extraction, profiles and matching.
 * Keep aliases deliberately precise: fuzzy string matching would incorrectly
 * equate skills such as Java and JavaScript.
 */
const SKILL_ALIASES: Record<string, string[]> = {
  "Angular": ["angular", "angularjs"],
  "TypeScript": ["typescript", "ts"],
  "JavaScript": ["javascript", "js", "ecmascript"],
  "HTML": ["html", "html5"],
  "CSS": ["css", "css3"],
  "React": ["react", "reactjs", "react.js"],
  "Vue.js": ["vue", "vuejs", "vue.js"],
  "Node.js": ["node", "nodejs", "node.js"],
  "Next.js": ["next", "nextjs", "next.js"],
  "NestJS": ["nest", "nestjs", "nest.js"],
  "Express": ["express", "expressjs", "express.js"],
  "REST APIs": ["rest api", "rest apis", "restful api", "restful apis"],
  "PostgreSQL": ["postgres", "postgresql"],
  "MySQL": ["mysql"],
  "SQL": ["sql"],
  "PL/SQL": ["pl/sql", "pl-sql", "plsql"],
  "MongoDB": ["mongo", "mongodb"],
  "Prisma": ["prisma", "prisma orm"],
  "Playwright": ["playwright"],
  "Spring Boot": ["spring boot", "springboot"],
  "PHP": ["php"],
  "Symfony": ["symfony"],
  "Python": ["python"],
  "Java": ["java"],
  "C": ["c language", "langage c"],
  "C++": ["c++", "cpp"],
  "C#": ["c#", "csharp"],
  "Git": ["git"],
  "Docker": ["docker"],
  "Kubernetes": ["kubernetes", "k8s"],
  "Linux": ["linux"],
  "Tailwind CSS": ["tailwind", "tailwind css", "tailwindcss"],
  "DaisyUI": ["daisyui", "daisy ui"],
  "GSAP": ["gsap", "greensock"],
  "Chart.js": ["chart.js", "chartjs"],
  "Power BI": ["power bi", "powerbi"],
  "JetBrains IDEs": ["jetbrains", "jetbrains ides"],
  "VMware": ["vmware"],
  "Agile": ["agile", "agile methods", "méthodes agiles"],
  "Scrum": ["scrum"],
  "Financial Modeling": ["financial modeling", "financial modelling", "modélisation financière"],
  "Data Analysis": ["data analysis", "analyse de données"],
  "Excel": ["excel", "microsoft excel"],
  "PowerPoint": ["powerpoint", "power point", "microsoft powerpoint"],
  "Pack Office": ["pack office", "ms office", "office suite"],
  "Microsoft Office": ["microsoft office"],
  "Word": ["microsoft word"],
  "VS Code": ["vs code", "vscode", "visual studio code"],
  "SolidWorks": ["solidworks", "solid works"],
  "ArtiosCAD": ["artioscad", "artios cad"],
  "Adobe Illustrator": ["adobe illustrator", "illustrator"],
  "Adobe Photoshop": ["adobe photoshop"],
  "Canva": ["canva"],
  "Esko WebCenter": ["esko webcenter", "webcenter", "esko webceter"],
  "Esko Automation Engine": ["esko automation engine", "automation engine", "esko automotion engine"],
  "SAP": ["sap"],
  "Salesforce": ["salesforce"],
  "AutoCAD": ["autocad"],
  "MATLAB": ["matlab"],
  "R": ["langage r"],
  "Ruby": ["ruby"],
  "Go": ["golang"],
  "Rust": ["rust"],
  "Scala": ["scala"],
  "Kotlin": ["kotlin"],
  "Swift": ["swift"],
  "Ruby on Rails": ["ruby on rails", "rails"],
  "Django": ["django"],
  "Flask": ["flask"],
  "FastAPI": ["fastapi"],
  "GraphQL": ["graphql"],
  "Redis": ["redis"],
  "Firebase": ["firebase"],
  "Oracle": ["oracle database", "oracle db"],
  "Azure": ["microsoft azure"],
  "Terraform": ["terraform"],
  "Ansible": ["ansible"],
  "Jenkins": ["jenkins"],
  "GitHub Actions": ["github actions"],
  "Jira": ["jira"],
  "Trello": ["trello"],
  "Notion": ["notion"],
  "Figma": ["figma"],
  "Clean Code": ["clean code"],
  "TDD": ["test driven development", "tdd"],
  "CI/CD": ["ci/cd", "ci cd"],
  "UML": ["uml"],
  "Pandas": ["pandas"],
  "NumPy": ["numpy"],
  "TensorFlow": ["tensorflow"],
  "PyTorch": ["pytorch"],
  "scikit-learn": ["scikit-learn", "scikit learn", "sklearn"],
  "Spark": ["apache spark"],
  "Hadoop": ["hadoop"],
  "Kafka": ["kafka"],
  "Elasticsearch": ["elasticsearch"],
  "Bash": ["bash", "shell scripting"],
  "GitHub": ["github"],
  "GitLab": ["gitlab"],
  "Bloomberg Terminal": ["bloomberg terminal"],
  "Tableau": ["tableau"],
  "Looker": ["looker"],
  "Google Analytics": ["google analytics"],
  "SEO": ["seo"],
  "Adobe InDesign": ["adobe indesign", "indesign"],
  "Adobe Premiere Pro": ["adobe premiere", "premiere pro"],
  "Fusion 360": ["fusion 360"],
  "CATIA": ["catia"],
  "Siemens NX": ["siemens nx"],
  "SketchUp": ["sketchup"],
  "COMSOL": ["comsol"],
  "LaTeX": ["latex"],
  "VBA": ["vba"],
  "DCF": ["dcf"],
  "LBO": ["lbo"],
  "IFRS": ["ifrs"],
  "GAAP": ["gaap"],
  "Bloomberg": ["bloomberg"],
  "Capital IQ": ["capital iq", "capitaliq"],
  "Valorisation": ["valorisation", "valuation"],
  "Comptabilité": ["comptabilité", "accounting"],
  "Audit": ["audit"],
  "Gestion de projet": ["gestion de projet", "gestion de projets", "project management"],
  // The skills a CV shows without naming them (cv-deduced-skills.ts), under
  // the spellings the model and the offers use for them.
  "Amélioration continue": ["amélioration continue", "continuous improvement"],
  "Contrôle qualité": ["contrôle qualité", "contrôle de la qualité", "quality control"],
  "Relation client": ["relation client", "relations clients", "relation clientèle", "service à la clientèle", "service client", "customer service"],
  "Gestion de caisse": ["gestion de caisse", "tenue de caisse"],
  "Gestion des stocks": ["gestion des stocks", "gestion de stock", "stock management", "inventory management"],
  "Tests automatisés": ["tests automatisés", "automated testing", "automated tests", "tests automatiques"],
  "Responsive design": ["responsive design", "design responsive", "responsive web design"],
  "Tableaux de bord": ["tableaux de bord", "création de tableaux de bord", "dashboards", "dashboarding"],
  "Data visualisation": ["data visualisation", "data visualization", "dataviz", "visualisation de données"],
  "Architecture événementielle": ["architecture événementielle", "event-driven architecture"],
  "Internationalisation": ["internationalisation", "internationalization", "i18n"],
  "Web scraping": ["web scraping", "scraping"],
  "Éco-conception": ["éco-conception", "écoconception", "ecodesign", "eco-design"],
  "Management d'équipe": ["management d'équipe", "team management", "encadrement d'équipe"],
  "Documentation technique": ["documentation technique", "technical documentation"],
};

function basicKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALIAS_TO_CANONICAL = new Map<string, string>();
for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
  ALIAS_TO_CANONICAL.set(basicKey(canonical), canonical);
  for (const alias of aliases) ALIAS_TO_CANONICAL.set(basicKey(alias), canonical);
}

export function canonicalizeSkillName(value: string): string {
  const trimmed = value.trim();
  return ALIAS_TO_CANONICAL.get(basicKey(trimmed)) ?? trimmed;
}

export function skillKey(value: string): string {
  return basicKey(canonicalizeSkillName(value));
}

export function skillsEquivalent(left: string, right: string): boolean {
  return skillKey(left) === skillKey(right);
}

export function normalizeSkillList(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const canonical = canonicalizeSkillName(value);
    const key = skillKey(canonical);
    if (key && !seen.has(key)) {
      seen.add(key);
      result.push(canonical);
    }
  }
  return result;
}

export function aliasesForSkill(value: string): string[] {
  const canonical = canonicalizeSkillName(value);
  return [canonical, ...(SKILL_ALIASES[canonical] ?? [])];
}
