import { MASTER_SKILLS } from "@/lib/constants";
import { aliasesForSkill, normalizeSkillList } from "@/lib/skill-normalization";
import type { ParsedCvData, ParsedCvEducation, ParsedCvExperience, ParsedCvLanguage, ParsedCvProject } from "@/lib/cv-parsed-data";
import { cleanItems } from "@/lib/profile-entries";
import { inferEducationLevel } from "@/lib/profile-form";
import { certificationsIn, profileLinksIn } from "@/lib/cv-extras";
import { canonicalLanguage, LANGUAGE_ALIASES } from "@/lib/language-names";
import { deducedSkills } from "@/lib/cv-deduced-skills";

/**
 * A fast local pass over a CV's extracted text.
 *
 * It reads a CV the way a person does: French and English headings, contact
 * details in a header line or spread down a side column, dates in months,
 * numbers or years, entries whose title, employer and period share a line.
 * When it is unsure it leaves the field empty: the profile form is where the
 * person checks and edits the draft, and the optional AI pass is a separate
 * action.
 *
 * The work stays linear in the bounded input size: every regex and lookup
 * table is compiled once, sections are scanned in one pass and lists are
 * deduplicated before they leave this module.
 */

const MAX_PARSE_CHARS = 100_000;
const MAX_LINES = 3_000;
const MAX_SUMMARY_CHARS = 1_200;

type Section =
  | "summary"
  | "experience"
  | "volunteering"
  | "associative"
  | "education"
  | "skills"
  | "languages"
  | "projects"
  | "certifications"
  | "other";

type ParsedSections = { header: string[]; sections: Record<Section, string[]> };

const emptySections = (): Record<Section, string[]> => ({
  summary: [],
  experience: [],
  volunteering: [],
  associative: [],
  education: [],
  skills: [],
  languages: [],
  projects: [],
  certifications: [],
  other: [],
});


const fold = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr-FR")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * A slot for the space an extractor dropped ("BuiltaJava", "introduction\u00e0Esko").
 *
 * The space is marked, not written: a global replace leaves the quiet flag of
 * "ignore case" on its last match, and the literal patterns tested right after
 * would silently become case-insensitive. Reading the text back, this module
 * restores every mark at once, which also ignores that flag.
 */
const WORD_GAP = "\u0001";
const WORD_GAP_RE = new RegExp(WORD_GAP, "g");

function respace(value: string) {
  return value.replace(/\S+/gu, (token) => {
    const key = fold(token).replace(/[^\p{L}\p{N}#+]/gu, "");
    if (SKILL_ALIAS_KEY_SET.has(key)) return token;
    // "DocuSign", "WebCenter", "JeSignExpert": a capital inside a short word
    // is a brand. Only a word in lower case glued to the next one, or a run
    // too long to be one word, lost its space.
    return token.replace(/[\p{L}]+/gu, (word) =>
      /^\p{Ll}{4,}/u.test(word) || word.length > 20 ? word.replace(/(?<=\p{Ll})(?=\p{Lu}(?:\p{Ll}){2,})/gu, WORD_GAP) : word);
  });
}

/** A value this module produced, its dropped spaces restored. */
function dropGap(value: string) {
  return value.replace(WORD_GAP_RE, " ");
}

/** Lettered-out words: "C h r i s t o p h e r B O N D I E R". */
function collapseLettering(value: string) {
  return value.replace(/(?:\p{L}\s){5,}\p{L}/gu, (run) => {
    const words: string[] = [];
    let word = "";
    for (const token of run.trim().split(/\s+/)) {
      if (word && /^\p{Lu}$/u.test(token) && /\p{Ll}$/u.test(word)) {
        words.push(word);
        word = token;
      } else {
        word += token;
      }
    }
    if (word) words.push(word);
    return words.join(" ");
  });
}

const SECTION_RULES: { section: Section; pattern: RegExp }[] = [
  { section: "summary", pattern: /^(?:a propos(?: de moi| du profil)?|about(?: me)?|profile|profil|summary|professional summary|resume|accroche|objectif(?: professionnel)?|presentation|intro(?:duction)?)$/ },
  { section: "experience", pattern: /^(?:experiences?(?: professionnelles?| de travail| personnelles?)?|professional experience|work experience|professional|work history|employment(?: history)?|career history|stages?|internships?|alternances?)$/ },
  { section: "volunteering", pattern: /^(?:benevolat|volunteering|volunteer(?: work| experience)?)$/ },
  { section: "associative", pattern: /^(?:engagements?(?: associatifs?| etudiants?)?|vie associative|activites associatives|associatif|associations?|extra[- ]?curricular(?: activities)?|leadership(?: & activities| and activities)?)$/ },
  { section: "education", pattern: /^(?:formations?(?: academiques?| scolaires?)?|education|academic background|parcours(?: academique| scolaire)?|etudes?|scolarite|diplomes?|degrees?)$/ },
  { section: "skills", pattern: /^(?:competences?(?: techniques?| organisationnelles?| informatiques?| applicatives?)?|skills?|hard skills|technical skills|expertises?|technologies|outils|logiciels|software|savoir[- ]faire)$/ },
  { section: "other", pattern: /^(?:soft skills|savoir[- ]etre)$/ },
  { section: "languages", pattern: /^(?:langues?(?: etrangeres?)?|languages?|language skills)$/ },
  { section: "projects", pattern: /^(?:projets?(?: personnels?| academiques?| selectionnes?| choisis| realises?| techniques?)?|projects?|selected projects|personal projects|portfolio)$/ },
  { section: "certifications", pattern: /^(?:certifications?(?: et licences?)?|certificates?|certificats?)$/ },
];
const COMPACT_SECTION_RULES = SECTION_RULES.map(({ section, pattern }) => ({
  section,
  pattern: new RegExp(pattern.source.replace(/ /g, ""), pattern.flags),
}));

/** Headings that look like a section but carry nothing this parser needs. */
const DECORATION_HEADING_RE =
  /^(?:informations?(?: personnelles?| generales?)?|personal (?:information|details|data)|coordonnees|contact|details|loisirs|interets|centres? d'?interet|hobbies|interests|references|awards|distinctions|recompenses|mise a jour|updated|niveau d'experience global|secteur)$/;

/** Lines an exporter adds around the CV ("CV FICTIF - DONNEES DE TEST"). */
const TRAILER_RE = /^(?:cv fictif|cv de synthese|synthetic cv|fictional (?:cv|resume)|cette page|\d+ of \d+)/i;

const URL_RE = /(?:https?:\/\/|www\.)\S+/i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const BULLET_RE = /^\s*(?:[•●▪◦*-]|\u2022|\u2013|\u2014)\s*/u;
/**
 * The separators a line uses between its parts. A hyphen only separates when
 * words sit on both sides and no period does: "As - Pilot" splits, "SaaS for
 * law firms - legal departments" does not.
 */
const SEPARATOR_RE = /\s+(?:\||·|•|\/|\t)\s+|\s+[-\u2013\u2014]\s+(?=[^\s.,;:])/u;
const TIME_PREFIX_RE = /^(?:[eé]t[eé]|summer|winter|hiver|printemps|spring|automne|autumn|fall)\s+\d{4}(?:\s*[-\u2013]\s*\d{4})?\s*:?\s*/i;

const MONTHS: Record<string, number> = {
  janvier: 1, janv: 1, jan: 1, january: 1, fevrier: 2, fevr: 2, fev: 2, february: 2, feb: 2, mars: 3, mar: 3, march: 3,
  avril: 4, avr: 4, apr: 4, april: 4, mai: 5, may: 5, juin: 6, jun: 6, june: 6, juillet: 7, juil: 7, jul: 7, july: 7,
  aout: 8, aug: 8, august: 8, septembre: 9, sept: 9, sep: 9, september: 9, octobre: 10, oct: 10, october: 10,
  novembre: 11, nov: 11, november: 11, decembre: 12, dec: 12, december: 12,
};

const MONTH_ALTERNATION =
  "(?:janv(?:ier)?|jan(?:uary)?|f[eé]vr?(?:ier)?|feb(?:ruary)?|mars|mar(?:ch)?|avr(?:il)?|apr(?:il)?|mai|may|juin|jun(?:e)?|juil(?:let)?|jul(?:y)?|ao[uû]t|aug(?:ust)?|sept?(?:embre|ember)?|oct(?:obre|ober)?|nov(?:embre|ember)?|d[eé]c(?:embre)?|dec(?:ember)?)\\.?";
const ONGOING = "(?:present|presents|presente|currently|current|today|now|aujourd'hui|a ce jour|en cours)";
const DATE_TOKEN = String.raw`(?:(?:0?[1-9]|1[0-2])\s*[/.\-]\s*(?:19|20|21)\d{2}|(?:19|20|21)\d{2}\s*[/.\-]\s*(?:0?[1-9]|1[0-2])|\b${MONTH_ALTERNATION}\s*(?:(?:19|20|21)\d{2}|\d{2})\b|\b(?:19|20|21)\d{2}\b|\b${ONGOING}\b)`;
const DATE_RANGE_SEPARATOR = String.raw`(?:\s*(?:[-\u2013\u2014\u2192~]|to|au|[àa]|and|et|jusqu['’]?(?:a|au)?|until)\s*|\s+from\s+|\s+(?=since\b)|\s+(?=depuis\b))`;
const DAY_MONTH_DATE = String.raw`(?:0?[1-9]|[12]\d|3[01])\s+${MONTH_ALTERNATION}\s+(?:19|20|21)\d{2}`;
const DAY_DATE_LINE_RE = new RegExp(String.raw`^(${DAY_MONTH_DATE})(?:${DATE_RANGE_SEPARATOR}(${DAY_MONTH_DATE}))?(?![\p{L}\d])`, "iu");
const DATE_RANGE_RE = new RegExp(String.raw`(?<![\p{L}\d])(${DATE_TOKEN})(?:${DATE_RANGE_SEPARATOR}(${DATE_TOKEN}))?(?![\p{L}\d])`, "giu");
const DATE_LINE_RE = new RegExp(String.raw`^(?:from\s+|since\s+|de\s+|du\s+|depuis\s+)?(${DATE_TOKEN})(?:${DATE_RANGE_SEPARATOR}(${DATE_TOKEN}))?(?![\p{L}\d])`, "iu");
const SEASON_DATE_LINE_RE = /^(?:[eé]t[eé]|summer|winter|hiver|printemps|spring|automne|autumn|fall)\s+((?:19|20|21)\d{2})\s*:?\s*/i;
const MONTH_RANGE_LINE_RE = new RegExp(String.raw`^(${MONTH_ALTERNATION})\s+(?:à|a|to|until)\s+(${MONTH_ALTERNATION})\s+((?:19|20|21)\d{2})\s*:?\s*`, "iu");


const LANGUAGE_PATTERNS = LANGUAGE_ALIASES.flatMap(({ canonical, aliases }) =>
  aliases.map((alias) => ({
    canonical,
    pattern: new RegExp(`(?:^|[^\\p{L}])${escapeRegex(fold(alias))}(?=$|[^\\p{L}])`, "iu"),
  })),
);

/**
 * The technologies and tools this parser knows, matched anywhere a CV writes
 * them: an experience, a project or a skills line all name skills.
 */
const CURATED_SKILLS: string[] = [
  ...MASTER_SKILLS,
  "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Git", "GitHub", "GitLab", "Linux", "Jira", "Trello", "Notion", "JetBrains IDEs", "VS Code",
  "Figma", "Tableau", "Looker", "Google Analytics", "SEO", "C++", "C#", "Rust", "Ruby", "PHP", "Kotlin", "Scala",
  "Django", "Flask", "FastAPI", "Spring Boot", "Symfony", "GraphQL", "Redis", "Firebase", "Oracle", "MongoDB",
  "Terraform", "Ansible", "Jenkins", "Agile", "Scrum", "Kanban", "UML", "Pandas", "NumPy", "TensorFlow", "PyTorch",
  "Spark", "Kafka", "Clean Code", "Express", "NestJS", "Next.js", "Vue.js", "Svelte", "Playwright", "Jest", "Selenium",
  "OpenGL", "Unity", "MATLAB", "RStudio", "VBA", "SAP", "Salesforce", "Photoshop", "Illustrator", "InDesign", "AutoCAD",
  "SolidWorks", "ArtiosCAD", "Adobe Illustrator", "Microsoft Office", "Esko Automation Engine", "Contrôle qualité", "CATIA", "Bloomberg", "Excel", "PowerPoint", "Word", "WordPress", "Shopify", "Postman", "Swagger",
  "Nginx", "TDD", "CI/CD", "REST APIs", "WebRTC", "WebSockets", "Arduino", "Raspberry Pi", "VMware", "VirtualBox",
  "Unreal Engine", ".NET", "Helm", "Pack Office", "Office 365", "Teams", "Zoom", "Esko WebCenter", "Jupyter",
  "scikit-learn", "SPSS", "STATA", "SAS", "REDCap", "QGIS", "Revit", "FreeRTOS", "KiCad", "Wireshark", "Bash",
  "FigJam", "Notion", "Latte", "Sketch", "Framer", "Miro", "Arduino", "Solidity", "Docker Compose", "Vitest",
  "GitHub Actions", "GitLab CI", "Fastify", "OAuth2", "Prisma", "Sequelize", "Chart.js", "Tesseract.js", "MapLibre GL JS", "Leaflet",
  "Socket.IO", "Supabase", "Vite", "Electron", "Tailwind CSS", "Canva",
  "Service à la clientèle", "Gestion de caisse", "Relation client",
];

/**
 * Everyday words that also name something technical. They count only where
 * the CV lists skills explicitly, never in prose.
 */
const AMBIGUOUS_SKILLS = new Set([
  "java", "c", "r", "go", "rust", "swift", "word", "teams", "zoom", "excel", "angular", "react", "notion", "express",
  "spring boot", "sas", "rstudio", "graph theory", "sorting", "complexity analysis", "accounting", "comptabilite", "agile", "clean code",
  "gestion de projet", "valorisation", "tableau", "service a la clientele", "gestion de caisse", "relation client",
]);

const SKILL_ALIAS_INDEX = (() => {
  const seen = new Map<string, string>();
  for (const skill of CURATED_SKILLS) {
    for (const alias of aliasesForSkill(skill)) {
      const key = fold(alias);
      if (key.length < 2 || seen.has(key)) continue;
      seen.set(key, skill);
    }
  }
  return [...seen.entries()]
    .sort((left, right) => right[0].length - left[0].length)
    .map(([key, skill]) => ({
      key,
      skill,
      pattern: new RegExp(`(?<![\\p{L}\\p{N}+#])${escapeRegex(key)}(?![\\p{L}\\p{N}+#])`, "iu"),
    }));
})();
const PRIMARY_SKILL_SET = new Set<string>(MASTER_SKILLS);
const SKILL_ALIAS_KEY_SET = new Set(SKILL_ALIAS_INDEX.map(({ key }) => key.replace(/[^\p{L}\p{N}#+]/gu, "")));

function knownSkills(text: string, options: { includeAmbiguous?: boolean } = {}) {
  const corpus = fold(text);
  const found: { skill: string; index: number; length: number }[] = [];
  for (const { skill, key, pattern } of SKILL_ALIAS_INDEX) {
    // An everyday word, in any of its spellings ("accounting" in "accounting
    // firms"), is not a skill in prose; a technical form ("reactjs") still is.
    if (!options.includeAmbiguous && AMBIGUOUS_SKILLS.has(key)) continue;
    const match = pattern.exec(corpus);
    if (!match) continue;
    // "C++" is not "C".
    if (key === "c" && /c\+\+/.test(corpus)) continue;
    if (skill === "JavaScript" && key === "js" && /[\p{L}\p{N}]+\.$/u.test(corpus.slice(0, match.index))) continue;
    found.push({ skill, index: match.index, length: match[0].length });
  }
  // "GitHub Actions" is one tool, not GitHub as well: a match inside a
  // longer one is dropped.
  const kept = found.filter((inner) => !found.some((outer) => outer !== inner && outer.length > inner.length
    && outer.index <= inner.index && inner.index + inner.length <= outer.index + outer.length));
  kept.sort((left, right) => left.index - right.index);
  return [...new Set(kept.map(({ skill }) => skill))];
}

function cleanLine(line: string) {
  const value = collapseLettering(line)
    .replace(/\u00a0/g, " ")
    .replace(BULLET_RE, "")
    // The dropped spaces are marked, not written: see respace above.
    .replace(/\u0001/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[|\s:]+$/g, "")
    .trim();
  return dropGap(respace(value)).trim();
}

function isTighter(line: string) {
  return (
    /^--\s*\d+\s+of\s+\d+\s*--$/.test(line.trim()) ||
    /^(?:page\s*)?\d+\s*\/\s*\d+$/.test(line.trim()) ||
    TRAILER_RE.test(line.trim())
  );
}

function plainHeading(line: string) {
  return fold(dropGap(cleanLine(line))).replace(/[#|:]+$/g, " ").replace(/\s+/g, " ").trim();
}



function sectionFor(line: string): Section | null {
  if (line.length > 160) return null;
  const heading = plainHeading(line);
  if (heading.length > 48 || heading.length === 0) return null;
  const compact = heading.replace(/\s+/g, "");
  return SECTION_RULES.find(({ pattern }) => pattern.test(heading))?.section
    ?? COMPACT_SECTION_RULES.find(({ pattern }) => pattern.test(compact))?.section
    ?? null;
}

function sectionWithRemainder(line: string) {
  const exact = sectionFor(line);
  if (exact) return { section: exact, remainder: "" };
  for (const match of line.matchAll(/\S+/gu)) {
    const end = (match.index ?? 0) + match[0].length;
    if (end > 60) break;
    const prefix = line.slice(0, end);
    const explicitSeparator = /^\s*[:|]\s*/.test(line.slice(end));
    if (!/^[\p{Lu}\s]+$/u.test(prefix) && !explicitSeparator) continue;
    const section = sectionFor(prefix);
    if (section) return { section, remainder: line.slice(end).trim() };
  }
  return null;
}

function isDecorationHeading(line: string) {
  const heading = plainHeading(line);
  return heading.length <= 40 && DECORATION_HEADING_RE.test(heading);
}

/** A label alone on its line ("Ville", "Secteur:") introduces the next one. */
function isLabelLine(line: string) {
  const value = cleanLine(line);
  return /^(?:ville|email|e-mail|mail|courriel|telephone|t[ée]l[ée]phone|phone|tel|mobile|adresse|address|linkedin|github|site|website|web|portfolio|secteur|niveau d'experience global)\s*:?$/i.test(value);
}

/** "Secteur: Autre, Production et fabrication" is a category, not a location. */
function isCategoryLine(line: string) {
  return /^[\p{L}][\p{L}\s'()\/-]{1,40}:\s+\S/u.test(cleanLine(line));
}


function scanSections(text: string): ParsedSections {
  const sections = emptySections();
  const header: string[] = [];
  let current: Section | null = null;
  let skipNext = false;
  const lines = text
    .slice(0, MAX_PARSE_CHARS)
    .replace(/\f/g, "\n")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .slice(0, MAX_LINES)
    .map((line) => line.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim())
    .map((line, index) => (!/^[A-Z\s]{4,}$/.test(line) && index < 15 ? collapseLettering(line) : line))
    .filter(Boolean)
    .filter((line) => !isTighter(line));

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const heading = sectionWithRemainder(line);
    if (heading) {
      current = heading.section;
      skipNext = false;
      if (heading.remainder) sections[current].push(heading.remainder);
      continue;
    }
    if (isDecorationHeading(line)) {
      skipNext = isLabelLine(line);
      continue;
    }
    // The first word of a heading set on two lines, "SELECTED" above
    // "PROJECTS", belongs to the heading.
    if (/^(?:selected|key|main|relevant|other|additional|academic|personal|professional|technical|soft|principaux|principales|autres)$/.test(plainHeading(line)) && lines[lineIndex + 1] && sectionWithRemainder(lines[lineIndex + 1])) continue;
    if (skipNext) {
      skipNext = false;
      continue;
    }
    if (isNameLine(line) && current !== "skills" && current !== "languages") {
      header.push(line);
      continue;
    }
    const leadingPeriod = line.match(DATE_LINE_RE) ?? line.match(DAY_DATE_LINE_RE) ?? line.match(SEASON_DATE_LINE_RE) ?? line.match(MONTH_RANGE_LINE_RE);
    const inlinePeriod = leadingPeriod ? null : rangeIn(line);
    if (leadingPeriod || inlinePeriod) {
      const remainder = leadingPeriod
        ? line.slice(leadingPeriod[0].length)
        : line.slice(inlinePeriod!.index + inlinePeriod!.raw.length);
      const context = sections[current ?? "other"].at(-1);
      const nextLines = lines.slice(lineIndex + 1, lineIndex + 3).join(" ");
      const educationCuePattern = /\b(?:baccalaur[eé]at|bachelor|licence|master|mba|msc|meng|bsc|phd|doctorat|dut|but\b|bts|deug|degree|dipl[oô]me|formation|first year|premi[eè]re ann[eé]e)\b/i;
      const educationCueInLine = educationCuePattern.test(remainder);
      const needsFallback: boolean = !current || !["experience", "education", "volunteering", "associative"].includes(current);
      const educationCue: boolean = educationCueInLine || (needsFallback && educationCuePattern.test(nextLines));
      const destination: Section = educationCue ? "education" : "experience";
      const educationRescue = current === "experience" && educationCueInLine;
      const experienceRescue = current === "education" && context?.trim().endsWith(":") && !educationCueInLine;
      if (needsFallback || educationRescue || experienceRescue) {
        if (context?.trim().endsWith(":")) {
          sections[current ?? "other"].pop();
          sections[destination].push(context);
        }
        current = destination;
      }
    }
    if (current) sections[current].push(line);
    else header.push(line);
  }
  return { header, sections };
}

// --- Contact -----------------------------------------------------------------

function cleanContactLine(line: string) {
  return line.replace(EMAIL_RE, " ").replace(URL_RE, " ").replace(/\s+/g, " ").trim();
}

const NAME_FORBIDDEN = /^(?:cv|resume|curriculum|vitae|engineer|developer|student|etudiant|etudiante|manager|consultant|consultante|intern|internship|stagiaire|design|temp|linkedin|github)$/i;

function isNameLine(line: string) {
  const value = cleanLine(line);
  if (value.length < 4 || value.length > 56 || /\d|@|https?:|www\.|:|\s[·|•]\s|\s[-\u2013\u2014]\s|\/|\|/.test(value)) return false;
  const words = value.split(/[\s-]+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;
  if (value.split(/\s+/).length !== words.length && !/^\p{Lu}[\p{Ll}]+-\p{Lu}/u.test(value)) return false;
  if (words.some((word) => NAME_FORBIDDEN.test(fold(word)))) return false;
  const titleCase = words.every((word) => /^\p{Lu}[\p{L}'’.-]*$/u.test(word));
  // A name in capitals is short next to a job title written in capitals.
  const allCapsName = words.every((word) => /^\p{Lu}{2,}$/u.test(word)) && value.length <= 28;
  return titleCase || allCapsName;
}

/** A surname-first header: "BONDIER Christopher" or "BONDIER, Christopher". */
function isReversedName(line: string) {
  const value = cleanLine(line);
  const match = value.match(/^(\p{Lu}[\p{L}'’-]{1,24})[,\s]+(\p{Lu}[\p{L}'’-]{1,24})$/u);
  if (!match) return false;
  return match[1] === match[1].toUpperCase() && match[2] !== match[2].toUpperCase();
}

function nameFromCandidate(value: string) {
  const names = value.split(/\s+/).filter(Boolean);
  if (names.length < 2) return null;
  if (isReversedName(value)) return { line: value, firstName: names[1], lastName: names[0] };
  return { line: value, firstName: names[0], lastName: names.slice(1).join(" ") };
}

function nameFromHeader(header: string[], allLines: string[]) {
  // The name sits at the top. A CV whose side column was serialised first has
  // its name a few decorative lines lower, never in the middle of the CV.
  for (const scope of [header.slice(0, 10), allLines.slice(0, 30)]) {
    for (const line of scope) {
      if (!isNameLine(line)) continue;
      const name = nameFromCandidate(cleanLine(line));
      if (name) return name;
    }
  }
  return { line: null as string | null, firstName: null as string | null, lastName: null as string | null };
}

function firstEmail(text: string) {
  return text.match(EMAIL_RE)?.[0] ?? null;
}

/** A phone number, digits only, with its "+" and its international prefix kept. */
function firstPhone(lines: string[]) {
  for (const line of lines.slice(0, 60)) {
    const matches = line.match(/\+\d[\d\s().-]{7,}\d|\d[\d\s().-]{7,}\d/g) ?? [];
    for (const candidate of matches) {
      if (!/^\+?[\d\s().-]+$/.test(candidate)) continue;
      const digits = candidate.replace(/\D/g, "");
      if (digits.length < 9 || digits.length > 15) continue;
      // A birth date is written like a phone number, and a plain year range
      // ("2022 - 2026") carries too few digits to be one.
      if (/^\d{2}[/.]\d{2}[/.]\d{4}$/.test(candidate.trim())) continue;
      if (/^\d{4}\s*[-/]\s*\d{4}$/.test(candidate.trim())) continue;
      if (digits.startsWith("00")) return `+${digits.slice(2)}`;
      if (digits.length === 10 && digits.startsWith("0")) return `+33${digits.slice(1)}`;
      return `+${digits}`;
    }
  }
  return null;
}

function cleanCityName(value: string) {
  const city = value
    .replace(/\s+\d+e\s*$/i, "")
    .replace(/\s*\(.*\)\s*$/, "")
    .replace(/[,;.\s]+$/g, "")
    .trim();
  if (!city || /\d/.test(city)) return null;
  const words = city.split(/\s+/);
  if (words.length > 3 || words.some((word) => !/^\p{Lu}/u.test(word))) return null;
  return city;
}

const STREET_RE = /\b(?:rue|avenue|av\.|boulevard|bd|route|chemin|impasse|place|all[ée]e|quai|street|road|rd\.)\b/i;

function cityFromSegment(segment: string) {
  const value = cleanContactLine(segment).replace(/^[,;.\s]+|[,;.\s]+$/g, "");
  if (!value || value.length > 80) return null;
  // A full postal address ends on its town: "12 rue X, 42260 Bussy-Albieux".
  const town = value.match(/\b\d{5}\s+(\p{Lu}[\p{L}'’ -]{1,40})$/u);
  if (town) return cleanCityName(town[1]);
  if (STREET_RE.test(value)) return null;
  const withPostal = value.match(/^(.+?)\s*\((\d{2,5})\)$/);
  if (withPostal) return cleanCityName(withPostal[1]);
  const postal = value.match(/^\d{5}\s+(.+)$/);
  if (postal) return cleanCityName(postal[1]);
  const first = value.split(",")[0].trim();
  if (first && first.length < value.length && /^\p{Lu}/u.test(first)) return cleanCityName(first);
  return cleanCityName(value);
}

function firstLocation(header: string[]) {
  const candidates = header.slice(0, 60);
  candidates.sort((left, right) => Number(EMAIL_RE.test(right) || /\+?\d[\d\s().-]{7,}\d/.test(right)) - Number(EMAIL_RE.test(left) || /\+?\d[\d\s().-]{7,}\d/.test(left)));
  for (const raw of candidates) {
    const line = cleanLine(raw);
    if (isLabelLine(line)) continue;
    const labelled = line.match(/^(?:ville|localisation|location|adresse|address)\s*[:|]\s*(.+)$/i);
    if (labelled) {
      const withoutAddress = labelled[1].split(",").map((part) => part.trim()).filter((part) => !STREET_RE.test(part) && !/^\d{4,6}$/.test(part));
      if (withoutAddress.length === 2 && /^\p{Lu}[\p{L}-]+$/u.test(withoutAddress[1])) {
        const city = cleanCityName(withoutAddress[0]);
        if (city) return `${city}, ${withoutAddress[1]}`;
      }
      const city = withoutAddress.map((part) => cityFromSegment(part)).find(Boolean);
      if (city) return city;
    }
    const move = line.match(/^(?:pr[eê]t\(?e?\)? [aà] d[eé]m[eé]nager|willing to relocate|open to relocat\w*|relocat(?:ion|e) to)\s*(?:[aà]|in|to)?\s*:?\s*(.+)$/i);
    if (move) {
      const city = cityFromSegment(move[1]);
      if (city) return city;
    }
    if (/^\+?[\d\s()./-]{8,}$/.test(line) || isNameLine(line) || isCategoryLine(line) || /\b(?:permis\s+[ab]|driving licence|driver'?s license)\b/i.test(line)) continue;
    for (const segment of line.split(SEPARATOR_RE).slice(0, 5)) {
      const clean = cleanContactLine(segment).replace(/^[,;.\s]+|[,;.\s]+$/g, "");
      if (!clean || EMAIL_RE.test(clean) || /@/.test(clean) || /^\+?[\d\s()./-]{8,}$/.test(clean) || (!/\d/.test(clean) && !/^[\p{Lu}]/u.test(clean))) continue;
      const city = cityFromSegment(clean);
      if (city) return city;
    }
  }
  return null;
}

// --- Dates -------------------------------------------------------------------

function dayFirst(value: string) {
  const words = value.trim().split(/\s+/);
  return words.length > 1 && /^\d{2}$/.test(words[0]);
}

function monthNumber(word: string): number | null {
  const key = fold(word).replace(/\.$/, "");
  if (MONTHS[key]) return MONTHS[key];
  const prefix = Object.keys(MONTHS).find((month) => month.startsWith(key) && key.length >= 3);
  return prefix ? MONTHS[prefix] : null;
}

function twoDigitYear(value: string) {
  return Number(value) > 50 ? `19${value}` : `20${value}`;
}

function dateValue(value: string | undefined | null): string | null {
  if (!value) return null;
  const normalized = value.replace(/\u00a0/g, " ").replace(/\.$/, "").trim().toLowerCase();
  if (new RegExp(`^${ONGOING}$`).test(normalized)) return "Aujourd'hui";
  const compact = normalized.replace(/\s+/g, "");
  const numeric = compact.match(/^(0?[1-9]|1[0-2])[/.\-]((?:19|20|21)\d{2})$/);
  if (numeric) return `${numeric[2]}-${numeric[1].padStart(2, "0")}`;
  const yearMonth = compact.match(/^((?:19|20|21)\d{2})[/.\-](0?[1-9]|1[0-2])$/);
  if (yearMonth) return `${yearMonth[1]}-${yearMonth[2].padStart(2, "0")}`;
  const words = normalized.split(/\s+/);
  if (words.length === 2) {
    const [first, second] = dayFirst(normalized) ? [words[1], words[0]] : [words[0], words[1]];
    const month = monthNumber(first);
    if (month && /^(?:\d{4}|\d{2})$/.test(second)) {
      const year = second.length === 2 ? twoDigitYear(second) : second;
      return `${year}-${String(month).padStart(2, "0")}`;
    }
    if (/^\d{4}$/.test(first) && monthNumber(second)) return `${first}-${String(monthNumber(second)).padStart(2, "0")}`;
  }
  if (words.length === 3 && /^(?:0?[1-9]|[12]\d|3[01])$/.test(words[0]) && monthNumber(words[1]) && /^(?:\d{4}|\d{2})$/.test(words[2])) {
    const year = words[2].length === 2 ? twoDigitYear(words[2]) : words[2];
    return `${year}-${String(monthNumber(words[1])).padStart(2, "0")}`;
  }
  return /^(?:19|20|21)\d{2}$/.test(normalized) ? normalized : null;
}

function parseRange(raw: string, start: string, end?: string) {
  const startDate = dateValue(start);
      if (end === undefined && /^(?:from|de|du)\s/i.test(raw.trim())) return null;
  let endDate = dateValue(end);
  if (end === undefined && new RegExp(`^${DAY_MONTH_DATE}$`, "iu").test(start.trim())) endDate = startDate;
  if (/\b(?:since|depuis)\b/i.test(raw) && startDate) endDate = "Aujourd'hui";
  if (end === undefined && startDate?.includes("-") && !/\b(?:since|depuis)\b/i.test(raw)) endDate = startDate;
  if (!startDate && endDate) return null;
  return { startDate, endDate };
}

/** The date range a line carries, with the text that matched it. */

function rangeIn(text: string) {
  const sinceMatch = text.match(new RegExp(String.raw`\b(?:since|depuis)\s+(${DATE_TOKEN})`, "iu"));
  if (sinceMatch?.index !== undefined) {
    const dates = parseRange(sinceMatch[0], sinceMatch[1]);
    if (dates) return { ...dates, raw: sinceMatch[0], index: sinceMatch.index };
  }
  DATE_RANGE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DATE_RANGE_RE.exec(text))) {
    const raw = match[0];
    // A lone year is only a period when a range follows it: "the 2024 report"
    // is a quantity.
    if (!match[2]) continue;
    const dates = parseRange(raw, match[1], match[2]);
    if (!dates) continue;
    return { ...dates, raw, index: match.index };
  }
  return null;
}

// --- Entries -----------------------------------------------------------------

const LOCATION_SEGMENT_RE = /\b[A-ZÉÈÀÂÎÔ][\p{L}'’.\-]+(?:\s+\p{Lu}[\p{L}'’.\-]+)?\s*\(\d{2,5}\)|\b\d{5}\s+[A-ZÉÈ][\p{L}'’.\- ]+/u;
const DEGREE_RE = /\b(?:bac(?:calaur[eé]at)?|bac\s*\+\s*\d|bachelor|licence|master|mba|msc|meng|bsc|phd|doctorat|doctorate|dut|but\b|bts|deug|d[ée]sa|associate|high school|engineering degree|dipl[oô]me|degree|[ée]cole|institut|university|academy|integrated masters)\b/i;
const STUDY_WORD_RE = /\b(?:ing[ée]nieur\w*|étudiant\w*|student|major|minor)\b/i;
const LEVEL_NOTE_RE = /\s*\((?:niveau|level|bac\s*\+\s*\d)[^)]*\)/i;
const INSTITUTION_RE = /\b(?:university|universit[eé]|college|institute|institut|school|lyc[eé]e|[ée]cole|cpe|iut|insa|grenoble inp|iut de)\b/i;
const INSTITUTION_LINE_RE = /^\s*(?:(?:the\s+)?university|universit[eé]|college|institute|institut|school|lyc[eé]e|[ée]cole|cpe|iut|insa|grenoble inp|iut de)(?=\s|$|[,.:])/iu;

function isInstitutionLine(value: string) {
  return INSTITUTION_LINE_RE.test(value) || /(?:-|\||·)\s*(?:cpe|iut|insa|grenoble inp)\b/i.test(value);
}

function isInstitutionNameContinuation(value: string) {
  return /^\p{Lu}[\p{L}.'’-]+(?:\s+(?:\p{Lu}[\p{L}.'’-]+|\d+)){1,5}(?:,|$)/u.test(value.trim());
}

function isDegreeText(value: string) {
  return DEGREE_RE.test(value) || STUDY_WORD_RE.test(value);
}

function looksLikeLocation(value: string) {
  return LOCATION_SEGMENT_RE.test(value) || /^[\p{L}'’.\- ]{2,30},\s*(?:\p{L}{3,})$/u.test(value);
}

function splitHeader(value: string) {
  const normalized = cleanLine(value).replace(/^[,|·]+|[,|·]+$/g, "").trim();
  if (!normalized) return [];
  const explicitCompany = normalized.match(/^(.+?)\s+(?:chez|at|@)\s+(.+)$/i);
  if (explicitCompany) return [cleanLine(explicitCompany[1]), cleanLine(explicitCompany[2])];
  return normalized.split(SEPARATOR_RE).map((part) => cleanLine(part)).filter(Boolean);
}

type DraftEntry = {
  lines: string[];
  bullets: string[];
  date: { startDate: string | null; endDate: string | null } | null;
  headerLineCount: number;
  /** The lines the CV marked with a bullet, as opposed to plain lines. */
  marked: Set<string>;
};

/**
 * Splits a section into entries. A date line opens an entry; so does a line
 * without a date once the current entry is closed by its own bullet list.
 * Text that wraps ("and enhancements.") or closes with a stack ("Angular ·
 * Node.js · TypeScript") does not end an entry, the date after it belongs to
 * the next one.
 */

function splitEntries(lines: string[]): DraftEntry[] {
  const entries: DraftEntry[] = [];
  let current: DraftEntry | null = null;
  let pendingContext: string | null = null;
  const start = (): DraftEntry => {
    const entry: DraftEntry = { lines: [], bullets: [], date: null, headerLineCount: 0, marked: new Set() };
    entries.push(entry);
    return entry;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const bullet = BULLET_RE.test(raw);
    const cleaned = cleanLine(raw);
    const line = /:\s*$/.test(raw) && !cleaned.endsWith(":") ? `${cleaned}:` : cleaned;
    if (!line) continue;

    const seasonLine = bullet ? null : line.match(SEASON_DATE_LINE_RE);
    const monthRangeLine = bullet ? null : line.match(MONTH_RANGE_LINE_RE);
    const dateLine = bullet ? null : line.match(DATE_LINE_RE) ?? line.match(DAY_DATE_LINE_RE) ?? seasonLine ?? monthRangeLine;
    const datedHeaderAhead = !bullet && lines.slice(index + 1, index + 5).some((next) => {
      const candidate = cleanLine(next);
      return DATE_LINE_RE.test(candidate) || DAY_DATE_LINE_RE.test(candidate) || SEASON_DATE_LINE_RE.test(candidate) || MONTH_RANGE_LINE_RE.test(candidate) || Boolean(rangeIn(candidate));
    });
    if (dateLine) {
      const dates = seasonLine
        ? { startDate: seasonLine[1], endDate: seasonLine[1] }
        : monthRangeLine
          ? parseRange(dateLine[0], `${monthRangeLine[3]} ${monthRangeLine[1]}`, `${monthRangeLine[3]} ${monthRangeLine[2]}`)
        : parseRange(dateLine[0], dateLine[1], dateLine[2]);
      if (!dates) {
        if (!current) current = start();
        current.lines.push(line);
        continue;
      }
      // An entry that already has its dates ends unless the lines just before
      // the date are a wrapped sentence or a technology stack (there is no
      // bullet between them): the date then starts the next entry.
      const separate = !current || !!current.date;
      if (!current || separate) {
        current = start();
        if (pendingContext) current.lines.push(pendingContext);
      }
      current.date = { startDate: dates.startDate, endDate: dates.endDate };
      current.headerLineCount = current.lines.length;
      const rest = cleanLine(line.slice(dateLine[0].length)).replace(/^[:|,;\-–—·]+/, "").trim();
      if (rest.length > 2 && !looksLikeLocation(rest)) {
        const titleAndDetail = !isDegreeText(rest) ? rest.match(/^(.{2,90}?)(?:,\s+|\s+[—–]\s+)(.{3,})$/u) : null;
        // A long sentence going on in lower case after its comma is one line,
        // not a title and its detail.
        const oneSentence = titleAndDetail && titleAndDetail[1].length > 40 && /^\p{Ll}/u.test(titleAndDetail[2]);
        if (titleAndDetail && !oneSentence) {
          current.lines.push(titleAndDetail[1]);
          current.headerLineCount += 1;
          current.bullets.push(titleAndDetail[2]);
        } else {
          current.lines.push(rest);
          current.headerLineCount += 1;
        }
      }
      continue;
    }

    if (bullet) {
      if (!current) current = start();
      current.bullets.push(line);
      current.marked.add(line);
      continue;
    }

    if (current && SEPARATOR_RE.test(line) && !/[.!?]$/.test(line) && knownSkills(line).length >= 2) continue;

    const inline = rangeIn(line);
    if (inline) {
      const before = cleanLine(line.slice(0, inline.index)).replace(/[:|,;\-–—·]+$/, "").replace(/\b(?:from|since|de|du|depuis)\s*$/i, "").trim();
      const after = cleanLine(line.slice(inline.index + inline.raw.length)).replace(/^[:|,;\-–—·]+/, "").trim();
      const target: DraftEntry = !current || current.date ? start() : current;
      if (target !== current && pendingContext) target.lines.push(pendingContext);
      target.date = { startDate: inline.startDate, endDate: inline.endDate };
      target.lines.push(...(before ? splitHeader(before) : []));
      target.headerLineCount = target.lines.length;
      if (after) target.lines.push(after);
      current = target;
      continue;
    }

    if (!current) current = start();
    if (current.date && /:\s*$/.test(line) && datedHeaderAhead) current = start();
    // A line without a date after an entry that already has bullets is a new
    // entry when it reads like a heading ("Transport Decision Support - Java").
    if (current.date && line.length <= 90 && /^\p{Lu}/u.test(line) && !/[.!?:]$/.test(line) && !(SEPARATOR_RE.test(line) && knownSkills(line).length >= 2) && (current.bullets.length || isDegreeText(line)) && datedHeaderAhead) current = start();
    const headerTail = current.lines[current.headerLineCount - 1] ?? "";
    if (current.date && current.headerLineCount > 0 && current.lines.slice(0, current.headerLineCount).some(isDegreeText) && /(?:\([^)]*$|\b(?:and|et|of|in|en|de|&))\s*$/i.test(headerTail)) {
      current.lines.push(line);
      current.headerLineCount += 1;
      continue;
    }
    if (current.date && current.lines.length >= current.headerLineCount) current.bullets.push(line);
    else {
      current.lines.push(line);
      if (line.length <= 120 && /:\s*$/.test(line) && datedHeaderAhead) pendingContext = line;
    }
  }

  for (const entry of entries) {
    const last = entry.bullets[entry.bullets.length - 1];
    // "Angular · Node.js · TypeScript · Agile" closing an entry is a stack, not
    // a duty.
    if (last && SEPARATOR_RE.test(last) && !/[.!?]$/.test(last) && knownSkills(last).length >= 2) entry.bullets.pop();
  }
  return entries;
}

function isLocationOnly(line: string | null) {
  if (!line) return false;
  if (isDegreeText(line)) return false;
  if (/^\p{Lu}[\p{L}'’.-]+\s+\d{1,2}e\s*\(\d{2,5}\)$/u.test(line)) return true;
  return looksLikeLocation(line) || /^[\p{L}'’.\- ]+,\s*[\p{L}'’.\- ]+$/u.test(line);
}

/**
 * The lines under an entry's header, as items: one per bullet or line. A line
 * that starts in lower case goes on with the one before it, the way a long
 * bullet wraps in a PDF.
 */
function itemsFrom(entry: DraftEntry): string[] {
  const timeHeader = entry.lines[0]?.match(TIME_PREFIX_RE);
  let lines = [...entry.lines.slice(Math.max(entry.headerLineCount, timeHeader ? 1 : 0)).filter((line) => !isLocationOnly(line)), ...entry.bullets];
  // When the CV lists the missions with bullets, the plain lines before them
  // are the frame, not missions: "Job d'été", "Missions principales :" or a
  // sentence on the company.
  const firstMarked = lines.findIndex((line) => entry.marked.has(line));
  if (firstMarked > 0) lines = lines.slice(firstMarked);
  return joinWrapped(lines.map(cleanLine).filter((line) => line && !isLanguageLine(line)));
}

/** Items from lines, a wrapped one put back on the line it continues: it
 * starts in lower case, or the line before ends on a comma or a connector
 * ("with", "pour"), the way a long bullet wraps in a PDF. */
function joinWrapped(lines: string[]): string[] {
  const items: string[] = [];
  for (const line of lines) {
    const previous = items.at(-1);
    if (previous && (/^[\p{Ll}(&]/u.test(line) || /(?:,|\b(?:et|and|de|des|du|of|the|with|avec|pour|for))$/iu.test(previous))) {
      items[items.length - 1] = `${previous} ${line}`;
    } else items.push(line);
  }
  return cleanItems(items);
}

function educationItemsFrom(entry: DraftEntry, institution: string): string[] {
  const items = itemsFrom(entry);
  if (!items.length || !institution) return items;
  const genericInstitution = /^(?:(?:the\s+)?university|universit[eé]|college|institute|institut|school|lyc[eé]e|[ée]cole|cpe|iut|insa)\s+/iu;
  const prefixes = [institution, institution.replace(genericInstitution, "")].filter(Boolean).sort((left, right) => right.length - left.length);
  const [first, ...rest] = items;
  for (const prefix of prefixes) {
    const match = first.match(new RegExp(`^${escapeRegex(prefix)}(?=$|[,\\s])`, "iu"));
    if (!match) continue;
    let remaining = first.slice(match[0].length).trimStart();
    remaining = remaining.replace(/^,\s*[^,]+,\s*(?:france|united states|usa|uk|united kingdom|canada|germany|spain|italy|switzerland|belgium|netherlands)\s*/i, "");
    return remaining ? [remaining, ...rest] : rest;
  }
  return items;
}

function experiencePlacement(lines: string[], headerLineCount: number) {
  const header = headerLineCount ? lines.slice(0, headerLineCount) : lines;
  if (header.length >= 2 && /:\s*$/.test(header[0])) {
    const organization = header[0].replace(/:\s*$/, "").replace(/\s*\(\d{2,5}\)/g, "").trim();
    return { title: cleanLine(header[1]), place: organization };
  }
  const candidates = header
    .map((line) => line.replace(TIME_PREFIX_RE, ""))
    .filter((line) => line && line.length <= 160)
    .slice(0, 4);
  if (candidates.length === 0) return { title: "", place: "" };
  const segments = candidates.flatMap((line) => (SEPARATOR_RE.test(line) ? splitHeader(line) : [line]));
  const title = segments[0];
      const place = segments.length >= 2
        ? removeLocationSegments(segments.slice(1).map((segment) => {
      if (/,/.test(segment) && /(?:\b(?:france|united states|usa|uk)\b|\(\d{2,5}\)|\b\d{5}\b)/i.test(segment)) {
        const parts = segment.split(",").map((part) => part.trim()).filter(Boolean);
        return parts.length > 2 ? parts[0] : "";
      }
      return segment;
    }).filter(Boolean).join(" · "))
    : "";
  return { title, place };
}

function removeLocationSegments(value: string) {
  return splitHeader(value)
    .flatMap((segment) => {
      if (isLocationOnly(segment)) return [];
      const parts = segment.split(/,\s*/).map((part) => part.trim()).filter(Boolean);
      const hasCountry = /\b(?:france|united states|usa|uk|united kingdom|canada|germany|spain|italy|switzerland|belgium|netherlands)\b/i.test(parts.at(-1) ?? "");
      if (hasCountry && parts.length === 2) return [];
      if (hasCountry && parts.length > 2) return [parts[0]];
      return [segment];
    })
    .join(" · ");
}

function educationPlacement(lines: string[], headerLineCount: number) {
  const rawHeader = headerLineCount ? lines.slice(0, headerLineCount) : lines;
  const header = rawHeader.flatMap((line, index) => {
    if (!/(?:\band|&)\s*$/i.test(line)) return [line];
    const continuationIndex = rawHeader.slice(index + 1, index + 4).findIndex((candidate) => !isLocationOnly(candidate));
    if (continuationIndex < 0) return [line];
    const nextIndex = index + 1 + continuationIndex;
    const next = rawHeader[nextIndex];
    const parts = splitHeader(next);
    if (parts.length < 2) return [line];
    const merged = `${line} ${parts[0]}`;
    return [merged, ...parts.slice(1)];
  });
  const finish = (degree: string, institution: string) => {
    let result = institution.trim();
    const institutionIndex = lines.findIndex((line) => line.trim() === result);
    if (institutionIndex >= 0 && /^(?:universit[eé]|university|college|institute|institut|school)$/i.test(result)) {
      const continuation = lines.slice(institutionIndex + 1, institutionIndex + 5).find(isInstitutionNameContinuation);
      const name = continuation?.split(",")[0]?.trim();
      if (name && /^\p{Lu}/u.test(name)) result = `${result} ${name}`;
    }
    result = result.replace(/,\s*[^,]+,\s*(?:france|united states|usa|uk|united kingdom|canada|germany|spain|italy|switzerland|belgium|netherlands)\s*$/i, "");
    return { degree: degree.trim(), institution: result };
  };
  if (header.length >= 2 && INSTITUTION_RE.test(header[0]) && isDegreeText(header[1])) {
    const institution = header[0].replace(/\s*\(\d{2,5}\)/g, "").replace(/:\s*$/, "").trim();
    return finish(header.slice(1).join(" "), institution);
  }
  if (header.length >= 2 && /:\s*$/.test(header[0]) && isDegreeText(header[1])) {
    const institution = header[0].replace(/:\s*$/, "").replace(/\s*\(\d{2,5}\)/g, "").trim();
    return finish(header.slice(1).join(" "), institution);
  }
  const followingInstitution = headerLineCount ? lines.slice(headerLineCount).find(isInstitutionLine) : undefined;
  const candidates = [...header, ...(followingInstitution ? [followingInstitution] : [])]
    .map((line) => line.replace(TIME_PREFIX_RE, ""))
    .filter((line) => line && !isLocationOnly(line) && line.length <= 200)
    .slice(0, 4);
  if (candidates.length === 0) return { degree: "", institution: "" };
  const first = candidates[0];
  const parts = splitHeader(first).filter((part) => !isLocationOnly(part));
  if (parts.length >= 2) {
    const degreeFirst = isDegreeText(parts[0]);
    return degreeFirst
      ? finish(parts[0], parts.slice(1).join(" · "))
      : finish(parts.slice(1).join(" · "), parts[0]);
  }
  const namedInstitution = candidates.slice(1).map((line) => splitHeader(line).find(isInstitutionLine)).find(Boolean);
  if (namedInstitution && isDegreeText(first)) return finish(first, namedInstitution);
  if (candidates.length >= 2) {
    const [second] = candidates.slice(1);
    const secondParts = splitHeader(second).filter((part) => !isLocationOnly(part));
    if (secondParts.length >= 2) {
      if (isDegreeText(first)) {
        const needsContinuation = /\b(?:and|et|&|of|in|en|de|,)$/i.test(first);
        const institutionParts = needsContinuation ? secondParts.slice(1) : secondParts;
        const institution = institutionParts.find((part) => INSTITUTION_RE.test(part)) ?? institutionParts[0] ?? "";
        return finish(needsContinuation ? `${first} ${secondParts[0]}` : first, institution.split(",")[0].trim());
      }
      return finish(`${first} ${secondParts[0]}`, secondParts.slice(1).join(" · "));
    }
    if (!isDegreeText(first) && isDegreeText(second)) return finish(second, first);
    if (isDegreeText(first)) return finish(first, second);
    return finish(first, second);
  }
  return finish(first, "");
}

// --- Skills and languages ----------------------------------------------------

function cleanSkillName(value: string) {
  return value
    .replace(/^[\s•●▪◦*#\-\u2022]+|[\s•●▪◦*#\-.,;]+$/gu, "")
    .replace(/^(?:et|and)\s+/i, "")
    .trim();
}

function isSkillToken(value: string) {
  const term = cleanSkillName(value);
  if (!term || term.length > 48) return false;
  if (!/\p{L}/u.test(term) && !/^(?:c\+\+|c#)$/i.test(term)) return false;
  if (/^\d+(?:[.,]\d+)?%?$/.test(term)) return false;
  if (term.split(/\s+/).length > 5) return false;
  if (/[.!?;]$/.test(term)) return false;
  return true;
}

function skillTokens(line: string) {
  if (/^certifications?\s+/i.test(line)) return [];
  const categoryText = cleanLine(line);
  const categoryLine = /^(?:languages?|frontend|backend|databases?|cloud(?:\s*&\s*devops)?|real[- ]time(?:\s*\/\s*integrations)?|programming|tools?|algorithms?\s*(?:&|and)\s*data structures?)\b/i.test(categoryText)
    || /^(?:comp[eé]tences?|skills?|technical skills|logiciels|outils|technologies|tools?)\s*[:|]/i.test(categoryText);
  const withoutLabel = line
    .replace(/^[^:]{2,40}:\s+(?=\S)/, "")
    .replace(/^(?:languages?|frontend|backend|databases?|cloud(?:\s*&\s*devops)?|real[- ]time(?:\s*\/\s*integrations)?|programming|tools?)\s+/i, "");
  const splitSkillItems = (value: string) => {
    const result: string[] = [];
    let depth = 0;
    let start = 0;
    for (let index = 0; index < value.length; index += 1) {
      if (value[index] === "(" || value[index] === "[") depth += 1;
      else if (value[index] === ")" || value[index] === "]") depth = Math.max(0, depth - 1);
      else if (depth === 0 && (/[ ,;·\t]/.test(value[index]) && value[index] !== " " || value[index] === "/" && /\s/.test(value[index - 1] ?? "") && /\s/.test(value[index + 1] ?? ""))) {
        result.push(value.slice(start, index));
        start = index + 1;
      }
    }
    result.push(value.slice(start));
    return result.flatMap((item) => (/\s{2,}/.test(item) ? item.split(/\s{2,}/) : [item]));
  };
  return splitSkillItems(withoutLabel)
    .map(cleanSkillName)
    .filter(isSkillToken)
    .flatMap((token) => {
      if (fold(token) === "c") return ["C"];
      const matches = knownSkills(token, { includeAmbiguous: true });
      if (matches.length) return matches;
      // Under a category ("Backend: Node.js, Fastify"), an unknown name is a
      // skill all the same, unless it is a spoken language or its level.
      return categoryLine && LANGUAGE_PATTERNS.some(({ pattern }) => pattern.test(fold(token))) ? [] : [token.replace(/^\p{Ll}(?=\p{Ll})/u, (first) => first.toUpperCase())];
    });
}

function dedupeSkills(values: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = fold(value).replace(/[^\p{L}\p{N}#+]/gu, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/**
 * Skills come from the skills section (read line by line, so a curated name
 * never leaks into the vocabulary), from every line that lists them, and
 * from the technologies named in the summary and the entries.
 */
function extractSkills(lines: string[], skillsSection: string[], contextText: string, projectTechnologies: string[]) {
  const found: string[] = [];
  for (const line of lines) {
    const labelled = line.match(/^\s*(?:comp[eé]tences?(?: techniques?)?|skills?|technical skills|logiciels|outils|technologies|tools)\s*[:|]\s*(.+)$/i);
    if (!labelled) continue;
    for (const token of skillTokens(labelled[1])) found.push(token);
  }
  // A skills line that wraps ("transactions &" then "concurrency") is read
  // whole.
  const skillLines: string[] = [];
  for (const line of skillsSection) {
    const previous = skillLines.at(-1);
    if (previous && /(?:[,&/+]|\b(?:and|et))\s*$/i.test(previous) && !BULLET_RE.test(line)) skillLines[skillLines.length - 1] = `${previous} ${line.trim()}`;
    else skillLines.push(line);
  }
  for (const line of skillLines) {
    for (const token of skillTokens(line)) found.push(token);
    // A line that wraps its technologies in prose still names known skills.
    for (const skill of knownSkills(line, { includeAmbiguous: true })) found.push(skill);
  }
  for (const line of lines) {
    if (line.length > 160 || /[.!?]$/.test(line) || !SEPARATOR_RE.test(line)) continue;
    const listed = knownSkills(line, { includeAmbiguous: true }).filter((skill) => PRIMARY_SKILL_SET.has(skill));
    if (listed.length >= 2) found.push(...listed);
  }
  for (const skill of knownSkills(contextText)) found.push(skill);
  found.push(...projectTechnologies);
  return normalizeSkillList(dedupeSkills(found));
}

function languageLevel(line: string): string | null {
  const levels = line.match(/\b(?:a1|a2|b1|b2|c1|c2)\b/gi) ?? [];
  if (levels.length) {
    const last = levels[levels.length - 1].toLowerCase();
    return { a1: "BASIC", a2: "BASIC", b1: "INTERMEDIATE", b2: "INTERMEDIATE", c1: "ADVANCED", c2: "FLUENT" }[last] ?? null;
  }
  if (/\b(?:native|maternelle|langue maternelle|mother tongue|natif)\b/.test(line)) return "NATIVE";
  if (/\b(?:bilingue|bilingual|fluent|courant|maitrise|proficient)\b/.test(line)) return "FLUENT";
  if (/\b(?:avance|advanced|professionnel|professional|expert)\b/.test(line)) return "ADVANCED";
  if (/\b(?:intermediaire|intermediate|notions?|moyen)\b/.test(line)) return "INTERMEDIATE";
  if (/\b(?:debutant|basique|basic|elementaire|elementary)\b/.test(line)) return "BASIC";
  return null;
}


/** A line that only states languages, "Français : langue maternelle |
 * Anglais : B2", wherever a two-column layout dropped it. */
function isLanguageLine(line: string) {
  if (line.length > 160) return false;
  const normalized = fold(line);
  return LANGUAGE_PATTERNS.some(({ pattern }) => pattern.exec(normalized)?.index === 0) && parseLanguages([], [line]).length > 0;
}

function parseLanguages(lines: string[], loneLines: string[]) {
  const found = new Map<string, ParsedCvLanguage>();
  // Outside the languages section, a line counts only when it pairs a
  // language with a level ("Anglais : courant").
  const candidates = [
    ...lines.map((line) => ({ line, loose: false })),
    ...loneLines.map((line) => ({ line, loose: true })),
  ];
  for (const { line, loose } of candidates) {
    if (!line || line.length > 220) continue;
    const normalized = fold(line);
    const matches = LANGUAGE_PATTERNS.flatMap(({ canonical, pattern }) => {
      const match = pattern.exec(normalized);
      return match ? [{ canonical, index: match.index, length: match[0].length }] : [];
    }).sort((left, right) => left.index - right.index || right.length - left.length);
    const seenInLine = new Set<string>();
    for (let index = 0; index < matches.length; index += 1) {
      const { canonical, index: start } = matches[index];
      const lineKey = `${canonical}:${start}`;
      if (seenInLine.has(lineKey)) continue;
      seenInLine.add(lineKey);
      const next = matches.slice(index + 1).find((candidate) => candidate.index > start && candidate.canonical !== canonical);
      const segment = normalized.slice(start, next?.index ?? normalized.length);
      const level = languageLevel(segment);
      // With no stated level, leave the entry to the person instead of
      // calling a language "intermediate" on their behalf.
      if (!level || (loose && !/[:|]/.test(segment) && !/[A-C][12]\b/i.test(segment) && !/\b(?:native|maternelle|mother tongue|bilingual|bilingue|fluent|courant|advanced|proficient|intermediate|basique|basic)\b/i.test(segment))) continue;
      found.set(canonical, { language: canonical, level });
    }
  }
  return [...found.values()];
}

// --- Projects ----------------------------------------------------------------

/** The setting a project heading names, in the profile's words. */
const PROJECT_SETTINGS: { value: string; pattern: RegExp }[] = [
  { value: "Projet personnel", pattern: /\s*[-–—(]?\s*\b(?:personal project|side project|projet personnel)\b\)?/i },
  { value: "Projet d'études", pattern: /\s*[-–—(]?\s*\b(?:academic project|school project|university project|student project|projet (?:d['’][ée]tudes?|acad[ée]mique|scolaire|universitaire|de groupe))\b\)?/i },
];
const PROJECT_SETTING_WORD_RE = /^(?:academic|school|university|student|universitaire|scolaire)\b/i;

/** A web address written without its scheme: "notes.example.com". */
const BARE_ADDRESS_RE = /\b(?:[\w-]+\.)+(?:com|fr|io|dev|app|net|org|me|eu|co|tech|site)\b(?:\/[^\s,;)]*)?/i;

function parseProjects(lines: string[]) {
  const result: ParsedCvProject[] = [];
  let current: { name: string; bullets: string[]; stack: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const { name, bullets, stack } = current;
    current = null;
    // "React / NextJS / Express, Academic ERP Project: Development of..." names
    // the stack first and the project after the comma.
    const prefix = name.match(/^([^,:]{2,60}),\s+(.+)$/);
    const prefixTech = prefix && !/[.]/.test(prefix[1]) ? prefix[1] : null;
    const head = cleanLine(prefixTech && prefix ? prefix[2] : name);
    const [headName, ...rest] = head.split(/\s*:\s+/);
    // "CPE Notes - notes.example.com Personal Project": the address and the
    // setting are read, then left out of the name.
    const setting = PROJECT_SETTINGS.find(({ pattern }) => pattern.test(headName))
      // "Academic ERP Project" keeps its name and says where it was done.
      ?? (PROJECT_SETTING_WORD_RE.test(headName) ? { value: "Projet d'études", pattern: /$^/ } : undefined);
    const address = headName.match(BARE_ADDRESS_RE)?.[0] ?? null;
    const inlineName = cleanLine(headName.replace(setting?.pattern ?? /$^/, "").replace(address ?? /$^/, "")).replace(/\s+[-–—]\s*$/, "");
    const trailingStack = inlineName.includes(" - ") ? inlineName.split(/\s+-\s+/).slice(1).join(" - ") : "";
    const title = cleanLine(inlineName.split(/\s+-\s+/)[0]).replace(/[,;.\s]+$/, "");
    const inlineDescription = rest.join(": ");
    const hasExplicitStack = Boolean(prefixTech || trailingStack || stack.length);
    const technologies = normalizeSkillList([
      ...(prefixTech ? knownSkills(prefixTech, { includeAmbiguous: true }) : []),
      ...(trailingStack ? knownSkills(trailingStack, { includeAmbiguous: true }) : []),
      // A stack line closing a project names its technologies, known or not:
      // "Angular · MapLibre GL JS · Tesseract.js".
      ...stack.flatMap((line) => [...skillTokens(line.replace(/^\u0002/, "")), ...knownSkills(line, { includeAmbiguous: true })]),
      ...(!hasExplicitStack ? knownSkills(inlineDescription, { includeAmbiguous: true }) : []),
      ...(!hasExplicitStack ? knownSkills(bullets.join(" ")) : []),
    ]);
    const highlights = joinWrapped([inlineDescription, ...bullets].map(cleanLine).filter(Boolean));
    if (!title) return;
    const text = `${name} ${highlights.join(" ")}`;
    const link = inferredUrl(text) ?? (address ? `https://${address}` : null);
    result.push({
      name: title,
      organization: setting?.value ?? null,
      startDate: null,
      endDate: null,
      highlights,
      technologies,
      url: link && !/github\.com\//i.test(link) ? link : null,
      repositoryUrl: link && /github\.com\//i.test(link) ? link : null,
    });
  };

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const line = cleanLine(raw);
    if (!line) continue;
    if (BULLET_RE.test(raw)) {
      if (current) current.bullets.push(line);
      continue;
    }
    const label = line.match(/^(?:tools?|technologies|stack|outils|technos)\s*:\s*(.+)$/i);
    if (label) {
      if (current) current.stack.push(label[1]);
      continue;
    }
    const nextIsBullet = Boolean(lines[index + 1] && BULLET_RE.test(lines[index + 1]));
    if (current && nextIsBullet && line.length <= 100 && /\s[-–—]\s/.test(line)) {
      flush();
      current = { name: line, bullets: [], stack: [] };
      continue;
    }
    // "Java · Algorithms · Data Structures" closes a project with its stack.
    if (current && SEPARATOR_RE.test(line) && line.length <= 120 && !/[.!?:]$|:\s/.test(line) && (!/\./.test(line) || knownSkills(line).length >= 2)) {
      current.stack.push(`\u0002${line}`);
      continue;
    }
    const nextIsDated = Boolean(lines[index + 1] && rangeIn(cleanLine(lines[index + 1])));
    if (current && !nextIsDated && /:\s/.test(line) && line.length <= 160) {
      flush();
      current = { name: line, bullets: [], stack: [] };
      continue;
    }
    if (current && /:\s/.test(current.name) && !BULLET_RE.test(raw) && !nextIsDated) continue;
    if (!current) {
      if ((nextIsDated && line.length <= 120) || nextIsBullet || /^.{2,80}:\s+\S/.test(line)) current = { name: line, bullets: [], stack: [] };
      continue;
    }
    current.bullets.push(line);
  }
  flush();
  return result;
}

function inferredUrl(text: string) {
  const match = text.match(URL_RE)?.[0]?.replace(/[.,;)]+$/, "");
  if (!match) return null;
  return /^https?:\/\//i.test(match) ? match : `https://${match}`;
}

// --- Summary, headline and study ---------------------------------------------

function summaryFrom(lines: string[]) {
  const summary = lines.map(cleanLine).filter(Boolean).join(" ").trim();
  if (!summary) return null;
  return summary.length > MAX_SUMMARY_CHARS ? `${summary.slice(0, MAX_SUMMARY_CHARS - 1).trimEnd()}…` : summary;
}

const LEVEL_RULES: { level: string; pattern: RegExp }[] = [
  { level: "PHD", pattern: /\b(?:phd|doctorat|doctoral|doctorate)\b/ },
  { level: "MASTER", pattern: /\b(?:master|mba|msc|meng|ms\b|integrated masters|bac\s*\+\s*[5-8]|diplome d'ingenieur|engineering degree|ecole d'ingenieur)\b/ },
  { level: "BACHELOR", pattern: /\b(?:bachelor|licence|bsc|bs\b|bac\s*\+\s*[34]|but\b)\b/ },
  { level: "ASSOCIATE", pattern: /\b(?:bts|dut|deug|associate|bac\s*\+\s*2)\b/ },
  { level: "HIGH_SCHOOL", pattern: /\b(?:baccalaureat|bac\b|high school|lycee)\b/ },
];

function educationLevelFrom(text: string) {
  const value = fold(text);
  if (/\bniveau licence\b/.test(value)) return "BACHELOR";
  const spoken = LEVEL_RULES.find(({ pattern }) => pattern.test(value))?.level ?? null;
  if (spoken) return spoken;
  // An engineering school with no precise level is read by its length: a
  // five-year curriculum is a master, a shorter one a bachelor.
  if (/\b(?:ecole d'ingenieur|diplome d'ingenieur|engineering degree|ingenieur)\b/.test(value)) {
    const years = [...value.matchAll(/\b(?:19|20)\d{2}\b/g)].map((match) => Number(match[0]));
    if (years.length >= 2) {
      const span = Math.max(...years) - Math.min(...years);
      return span >= 5 ? "MASTER" : "BACHELOR";
    }
    return /\b(?:premiere annee|1ere annee|first year)\b/.test(value) ? "BACHELOR" : "MASTER";
  }
  return null;
}

function fieldOfStudyFrom(lines: string[]) {
  const packagingIndex = lines.findIndex((line) => /\b(?:bachelor\s+universitaire\s+de\s+technologie|but)\s+/i.test(line));
  const packagingDegree = packagingIndex >= 0
    ? lines[packagingIndex].match(/\b(?:bachelor\s+universitaire\s+de\s+technologie|but)\s+(?:(?:in|en|of)\s+)?(.+?)(?=\s*\(but\b|\s+[-–—]\s+|[|;. ]?\s*$)/i)
    : null;
  if (packagingDegree) {
    const subject = cleanLine(packagingDegree[1]).replace(LEVEL_NOTE_RE, "").trim();
    const next = lines[packagingIndex + 1];
    const pathwaySource = [lines[packagingIndex], ...(next && !isInstitutionLine(next) && !rangeIn(next) ? [next] : [])].join(" ");
    const pathway = pathwaySource.match(/\bparcours\s+([^|,;.]{3,72})/i);
    return pathway ? `${subject}, parcours ${cleanLine(pathway[1])}` : subject || null;
  }
  for (let index = 0; index < lines.length; index += 1) {
    let degreeLine = splitHeader(lines[index])[0] ?? lines[index];
    const period = rangeIn(degreeLine);
    if (period) degreeLine = degreeLine.slice(0, period.index).replace(/\b(?:from|since|de|du)\s*$/i, "").trim();
    if (/\b(?:and|et|&)$/i.test(degreeLine) && lines[index + 1]) {
      degreeLine += ` ${splitHeader(lines[index + 1])[0] ?? lines[index + 1]}`;
    }
    const engineeringSubject = cleanLine(degreeLine).match(/\bengineering degree\s*(?:[, :]?\s*)(?:in\s+)?(.+?)(?=\s*(?:[-(]|\swith|\sfor|\sparcours|$|\.|,))/iu)
      ?? cleanLine(degreeLine).match(/\bdipl[oô]me\s+(?:d['’]\s*)?ing[eé]nieur\s*[, :]\s*([^|;.]+)/iu);
    if (engineeringSubject) {
      const subject = cleanLine(engineeringSubject[1]).replace(/\s*&\s*/g, " and ").replace(/\s+(?:and|et)$/, "");
      if (subject) return subject;
    }
    const standardSubject = cleanLine(degreeLine).match(
      /\b(?:master|bachelor)\s+of\s+(?:science|arts|technology|engineering)\s+in\s+([\p{L}\s&,'’-]{3,70}?)(?=\s*(?:[-(]|\swith|\sfor|\sparcours|$|\.|,))/iu,
    ) ?? cleanLine(degreeLine).match(
      /\b(?:meng|m\.sc\.?|msc|mba|bsc|b\.sc\.?|beng|b\.eng\.?|bs|ms)\s+(?:in\s+)?([\p{L}\s&,'’-]{3,70}?)(?=\s*(?:[-(]|\swith|\sfor|\sparcours|$|\.|,))/iu,
    );
    if (standardSubject) {
      const subject = cleanLine(standardSubject[1]).replace(/\s*&\s*/g, " and ").replace(/\s+(?:and|et)$/, "");
      if (subject) return subject;
    }
    const degreeSubject = cleanLine(degreeLine).match(
      /\b(?:bachelor(?: of (?:science|arts|technology|engineering))?|licence|master|engineering degree|degree|dipl[oô]me|but|bts|dut|meng|msc|mba|bsc|beng|bs|ms)\s+(?:(?:in|en|of|de)\s+)?([\p{L}\s&,'’-]{3,70}?)(?=\s*(?:[-(]|\swith|\sfor|\sparcours|$|\.|,))/iu,
    );
    if (degreeSubject) {
      const subject = cleanLine(degreeSubject[1]).replace(/\s*&\s*/g, " and ").replace(/\s+(?:and|et)$/, "").replace(/^(?:professionnel(?:le)?|professional)\s+/i, "");
      if (subject && !/^(?:sciences?|arts?|science|studies|professionnel|professional|the|the )$/i.test(subject)) return subject;
    }
  }
  for (const line of lines) {
    const explicit = line.match(/\b(?:sp[eé]cialit[eé]|sp[eé]cialisation|speciali[sz]ation|major|domaine|field of study|parcours|concentration)\s*(?:en|in)?\s*[:|,-]?\s*([^|,;.]{3,72})/i);
    if (explicit) return cleanLine(explicit[1]) || null;
  }
  return null;
}

/** How many years the dated education entries cover. */
function educationYears(education: ParsedCvEducation[]) {
  let total = 0;
  for (const entry of education) {
    const start = entry.startDate ? Number(entry.startDate.slice(0, 4)) : null;
    const end = entry.endDate && entry.endDate !== "Aujourd'hui" ? Number(entry.endDate.slice(0, 4)) : null;
    if (start && end) total += Math.max(0, end - start);
  }
  return total;
}

/** A title line under the name, or the line that says what the person seeks. */
function headlineFrom(header: string[], nameLine: string | null) {
  const explicit = header.map((line) => line.match(/^(?:titre|headline|profession|poste recherche|desired role)\s*[:|]\s*(.{3,130})$/i)?.[1] ?? null).find(Boolean);
  if (explicit) return cleanLine(explicit);
  const index = nameLine ? header.findIndex((line) => cleanLine(line) === nameLine) : -1;
  const after = index >= 0 ? header.slice(index + 1) : [];
  for (const raw of after.slice(0, 4)) {
    const line = cleanContactLine(raw);
    if (!line || line.length < 3 || line.length > 130) continue;
    if (/^\+?[\d\s()./-]{8,}$/.test(line) || EMAIL_RE.test(raw) || URL_RE.test(raw)) continue;
    // A contact line: a phone number or a bare address among other details.
    if (/(?:\+?\d[\s.-]?){9,}/.test(raw) || /\b[\w-]+\.(?:com|fr|io|dev|net|org|me|eu|app)\b/i.test(raw)) continue;
    if (isNameLine(line) || rangeIn(line) || isCategoryLine(raw) || isLabelLine(line) || /^(?:pr[eê]t\(?e?\)? [aà] d[eé]m[eé]nager|willing to relocate)\b/i.test(line)) continue;
    if (line.split(/\s+/).length > 12) continue;
    return cleanLine(line);
  }
  // No title line: the field stays empty rather than borrowing a degree or
  // a sentence the person did not write as their title.
  return null;
}

const ASSOCIATION_RE = /\b(?:association|asso|bde|bds|bda|bureau des (?:[ée]l[eè]ves|[ée]tudiants|sports|arts)|student (?:union|association|council|society)|junior[- ]entreprise|club)\b/i;
const ROLE_ONLY_RE = /^(?:b[ée]n[ée]vol(?:at|e)|volunteer(?:ing)?)$/i;

/** "Festival X - Lyon" without its town. */
const withoutPlace = (value: string) => value.split(/\s+[-–—]\s+/)[0].trim();

const capitalized = (value: string) => value.replace(/^\p{Ll}/u, (first) => first.toUpperCase());

/**
 * The roles held in one association, as one personal experience: the
 * association names it, it spans every role, and each role is one of its
 * points, with its own years when they differ ("Membre du conseil
 * d'administration (2020-2022)").
 */
function associationProjects(entries: ParsedCvExperience[]): ParsedCvProject[] {
  const groups = new Map<string, ParsedCvExperience[]>();
  for (const entry of entries) {
    const key = fold(withoutPlace(entry.company || entry.title)).replace(/['’]/g, "'");
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups.values()].map((roles) => {
    const starts = roles.map((role) => role.startDate).filter((value): value is string => Boolean(value)).sort();
    const ends = roles.map((role) => role.endDate);
    const startDate = starts[0] ?? null;
    const endDate = ends.some((value) => value === null || value === "Aujourd'hui") ? null : (ends.filter(Boolean).sort().at(-1) ?? null);
    const span = (role: ParsedCvExperience) => {
      if (roles.length < 2 || (role.startDate === startDate && role.endDate === endDate)) return "";
      const years = [role.startDate, role.endDate].map((value) => value?.slice(0, 4)).filter(Boolean);
      return years.length ? ` (${[...new Set(years)].join("-")})` : "";
    };
    return {
      name: withoutPlace(roles[0].company || roles[0].title),
      organization: "Association",
      startDate,
      endDate,
      highlights: joinWrapped(roles.flatMap((role) => [role.company ? `${role.title}${span(role)}` : "", ...role.missions]).filter(Boolean)).map(capitalized),
      technologies: [],
      url: null,
      repositoryUrl: null,
    };
  });
}

/** Parse common CV structure locally, without network, model setup or retries. */
export function parseCvWithRules(rawText: string): ParsedCvData {
  const boundedText = rawText.slice(0, MAX_PARSE_CHARS);
  const { header, sections } = scanSections(boundedText);
  const allLines = [...header, ...Object.values(sections).flat()];

  const name = nameFromHeader(header, allLines);
  const email = firstEmail(boundedText);
  const phone = firstPhone(header);
  const location = firstLocation(header);

  const experienceEntries = splitEntries(sections.experience);
  // Volunteering and student life are personal experiences, in the profile's
  // third list, with their setting.
  const engagementEntries = [
    ...splitEntries(sections.volunteering).map((entry) => ({ entry, setting: "Bénévolat" })),
    ...splitEntries(sections.associative).map((entry) => ({ entry, setting: "Association" })),
  ];
  for (const entry of [...experienceEntries, ...engagementEntries.map(({ entry }) => entry)]) {
    if (!entry.headerLineCount) continue;
    const next = entry.lines[entry.headerLineCount] ?? entry.bullets[0];
    if (next && next.length <= 120 && /^[\p{Lu}][\p{L}\d'’&.-]{1,40},\s*\S/u.test(next)) {
      if (entry.lines[entry.headerLineCount]) entry.headerLineCount += 1;
      else {
        entry.lines.splice(entry.headerLineCount, 0, entry.bullets.shift()!);
        entry.headerLineCount += 1;
      }
    }
  }
  const educationEntries = splitEntries(sections.education).filter((entry) => entry.date || entry.lines.length || entry.bullets.length);
  for (const entry of educationEntries) {
    if (!entry.headerLineCount) continue;
    const institutionIndex = entry.lines.slice(entry.headerLineCount).findIndex(isInstitutionLine);
    if (institutionIndex >= 0) {
      const institution = entry.lines[entry.headerLineCount + institutionIndex];
      const splitInstitution = /^(?:universit[eé]|university|college|institute|institut|school)$/i.test(institution.trim());
      let extraLine = 0;
      if (splitInstitution) {
        const following = entry.lines.slice(entry.headerLineCount + institutionIndex + 1, entry.headerLineCount + institutionIndex + 5);
        const continuationIndex = following.findIndex(isInstitutionNameContinuation);
        if (continuationIndex >= 0 && !rangeIn(following[continuationIndex])) extraLine = continuationIndex + 1;
      }
      entry.headerLineCount += institutionIndex + 1 + extraLine;
      if (splitInstitution && extraLine === 0) {
        const bulletContinuationIndex = entry.bullets.findIndex(isInstitutionNameContinuation);
        if (bulletContinuationIndex >= 0) {
          const continuation = entry.bullets.splice(bulletContinuationIndex, 1)[0];
          entry.lines.splice(entry.headerLineCount, 0, continuation);
          entry.headerLineCount += 1;
        }
      }
    }
    else {
      const institutionBulletIndex = entry.bullets.findIndex((line) => INSTITUTION_LINE_RE.test(line));
      if (institutionBulletIndex >= 0) {
        const institutionLine = entry.bullets.splice(institutionBulletIndex, 1)[0];
        entry.lines.splice(entry.headerLineCount, 0, institutionLine);
        entry.headerLineCount += 1;
        if (/^(?:universit[eé]|university|college|institute|institut|school)$/i.test(institutionLine.trim())) {
          const continuationIndex = entry.lines.slice(entry.headerLineCount, entry.headerLineCount + 4).findIndex(isInstitutionNameContinuation);
          if (continuationIndex >= 0) entry.headerLineCount += continuationIndex + 1;
        }
      }
    }
  }

  const readEntries = experienceEntries
    .filter((entry) => entry.date || entry.bullets.length)
    .map((entry) => {
      const { title, place } = experiencePlacement(entry.lines, entry.headerLineCount);
      return { title, company: place, startDate: entry.date?.startDate ?? null, endDate: entry.date?.endDate ?? null, missions: itemsFrom(entry) };
    })
    .filter((entry) => entry.title || entry.company);
  const isVolunteering = (title: string) => /(?:b[eé]n[eé]vol|volunteer)/i.test(title);
  // A role in an association or a student club, listed among the jobs by a
  // CV that has no section for it, is a personal experience too.
  const isAssociation = (entry: ParsedCvExperience) => ASSOCIATION_RE.test(`${entry.title} ${entry.company}`);
  const experiences: ParsedCvExperience[] = readEntries
    .filter((entry) => !isVolunteering(entry.title) && !isAssociation(entry))
    .filter((entry) => !/^(?:participation|contribution)\b/i.test(entry.title));
  const engagements: ParsedCvProject[] = [
    ...readEntries.filter((entry) => isVolunteering(entry.title)).map((entry) => ({ entry, setting: "Bénévolat" })),
    ...engagementEntries
      .filter(({ entry }) => entry.date || entry.bullets.length || entry.lines.length)
      .map(({ entry, setting }) => {
        const { title, place } = experiencePlacement(entry.lines, entry.headerLineCount);
        return { entry: { title, company: place, startDate: entry.date?.startDate ?? null, endDate: entry.date?.endDate ?? null, missions: itemsFrom(entry) }, setting };
      }),
  ]
    .filter(({ entry }) => entry.title || entry.company)
    .map(({ entry, setting }) => ({
      // "Bénévolat" alone is the setting, not a name: the event or the
      // association names the experience.
      name: ROLE_ONLY_RE.test(entry.title) && entry.company ? withoutPlace(entry.company) : [entry.title, entry.company].filter(Boolean).join(" - "),
      organization: setting,
      startDate: entry.startDate,
      endDate: entry.endDate,
      highlights: entry.missions.map(capitalized),
      technologies: [],
      url: null,
      repositoryUrl: null,
    }));
  engagements.unshift(...associationProjects(readEntries.filter((entry) => !isVolunteering(entry.title) && isAssociation(entry))));
  const latestProfessionalStart = experiences
    .filter((entry) => !/(?:b[eé]n[eé]vol|volunteer)/i.test(entry.title))
    .map((entry) => entry.startDate)
    .filter((value): value is string => !!value)
    .sort()
    .at(-1);
  if (latestProfessionalStart?.includes("-")) {
    for (const entry of experiences) {
      if (entry.startDate === latestProfessionalStart && entry.endDate === latestProfessionalStart && !/(?:b[eé]n[eé]vol|volunteer)/i.test(entry.title)) entry.endDate = null;
    }
  }

  const educationHistory: ParsedCvEducation[] = educationEntries
    .map((entry) => {
      const placement = educationPlacement([...entry.lines, ...entry.bullets], entry.headerLineCount);
      let degree = placement.degree;
      const institution = placement.institution;
      const programmeNote = entry.lines.slice(0, entry.headerLineCount).find((line) => /^\([\p{Lu}\d-]{2,}\)$/u.test(line));
      if (programmeNote && degree && !degree.includes(programmeNote)) degree = `${degree} ${programmeNote}`;
      return {
        degree,
        institution,
        startDate: entry.date?.startDate ?? null,
        endDate: entry.date?.endDate ?? null,
        highlights: educationItemsFrom(entry, institution),
        level: inferEducationLevel(degree) || null,
      };
    })
    .filter((entry) => entry.degree || entry.institution)
    .sort((left, right) => (right.startDate ?? "").localeCompare(left.startDate ?? ""));

  const educationText = sections.education.join(" ");
  // A programme left after its first semester is not the degree the person
  // holds or prepares.
  const leftEarly = (entry: ParsedCvEducation) => /(?:semestre|semester).*(?:1|premier|first|uniquement|only)/i.test(`${entry.degree} ${entry.highlights.join(" ")}`);
  const levelRank = (entry: ParsedCvEducation) => ["HIGH_SCHOOL", "ASSOCIATE", "BACHELOR", "MASTER", "PHD"].indexOf(entry.level ?? "");
  const mainDegree = educationHistory
    .filter((entry) => !leftEarly(entry) && entry.degree)
    .reduce<ParsedCvEducation | null>((best, entry) => (!best || levelRank(entry) > levelRank(best) ? entry : best), null);
  const graduationYear =
    educationHistory
      .filter((entry) => !leftEarly(entry))
      .map((entry) => Number(entry.endDate?.slice(0, 4) ?? entry.startDate?.slice(0, 4) ?? NaN))
      .filter((year) => Number.isFinite(year) && year <= 2150)
      .sort((left, right) => right - left)[0] ?? null;
  const yearsMatch = boundedText.match(/\b(\d{1,2})\s*\+?\s*(?:ans?|years?)\s+(?:d['’]experience|of experience|experience professionnelle)/i);

  const projects = [...parseProjects(sections.projects), ...engagements];
  const headline = headlineFrom(header, name.line);
  const summary = summaryFrom(sections.summary) ?? summaryFrom(header.filter((line) => {
    const value = cleanLine(line);
    return value.length >= 24 && value !== headline && !EMAIL_RE.test(value) && !URL_RE.test(value) && !STREET_RE.test(value) && !/\b\d{5}\b/.test(value) && !/^\+?[\d\s()./-]{8,}$/.test(value) && !isLabelLine(value) && !isCategoryLine(value) && !/^(?:pr[eê]t\(?e?\)? [aà] d[eé]m[eé]nager|willing to relocate)\b/i.test(value);
  }));
  const yearsOfExperience = yearsMatch
    ? Number(yearsMatch[1])
    : experiences.length
      ? experienceYears(experiences)
      : null;

  const languages = withCertifications(
    parseLanguages(
      sections.languages,
      [...header, summary ?? "", ...sections.experience, ...sections.education],
    ),
    certificationsIn([...sections.languages, ...sections.certifications, ...sections.skills, ...sections.other, summary ?? ""].join("\n")),
  );
  // Inside this module "Aujourd'hui" marks an entry still going on; the
  // profile says it with an empty end.
  const ongoing = (value: string | null) => (value === "Aujourd'hui" ? null : value);

  return {
    firstName: name.firstName,
    lastName: name.lastName,
    email,
    phone,
    location,
    headline,
    summary,
    ...profileLinksIn(boundedText, header),
    educationLevel: educationLevelFrom(educationText) ?? (educationYears(educationHistory) >= 5 ? "MASTER" : null),
    fieldOfStudy: (mainDegree && fieldOfStudyFrom([mainDegree.degree])) || fieldOfStudyFrom(sections.education),
    graduationYear,
    yearsOfExperience,
    skills: normalizeSkillList([
      ...extractSkills(allLines, sections.skills, [summary ?? "", ...sections.experience, ...sections.volunteering, ...sections.associative, ...experiences.flatMap((entry) => entry.missions), ...projects.flatMap((project) => project.highlights)].filter(Boolean).join(" \n"), projects.flatMap((project) => project.technologies)),
      // Then what the path shows without naming it, after the skills written.
      ...deducedSkills([
        summary ?? "",
        ...experiences.flatMap((entry) => [entry.title, ...entry.missions]),
        ...projects.flatMap((project) => [project.name, ...project.highlights]),
        ...educationHistory.flatMap((entry) => entry.highlights),
      ].join("\n")),
    ]),
    languages,
    experiences: experiences.map((entry) => ({ ...entry, endDate: ongoing(entry.endDate) })),
    educationHistory: educationHistory.map((entry) => ({ ...entry, endDate: ongoing(entry.endDate) })),
    projects: projects.map((entry) => ({ ...entry, endDate: ongoing(entry.endDate) })),
  };
}

/** Puts each certificate on the language it proves, when the CV lists that
 * language: a level is not invented for a language named nowhere else. */
function withCertifications(languages: ParsedCvLanguage[], found: ReturnType<typeof certificationsIn>): ParsedCvLanguage[] {
  if (!found.length) return languages;
  const canonicalOf = canonicalLanguage;
  return languages.map((language) => {
    const certifications = found
      .filter((certification) => canonicalOf(certification.language) === canonicalOf(language.language))
      .map(({ name, score }) => ({ name, score }));
    return certifications.length ? { ...language, certifications } : language;
  });
}

/** Professional experience spans the period covered by its entries. */
function experienceYears(experiences: ParsedCvExperience[]) {
  if (experiences.some((entry) => entry.endDate === "Aujourd'hui")) return null;
  const spans = experiences
    .filter((entry) => !/\b(?:projet|project|membre|member|participation|conseil d'administration|board)\b/i.test(entry.title))
    .map((entry) => {
      const start = entry.startDate?.match(/^(\d{4})(?:-(\d{2}))?$/);
      const end = entry.endDate?.match(/^(\d{4})(?:-(\d{2}))?$/);
      if (!start || !end) return null;
      const startMonth = Number(start[1]) * 12 + (start[2] ? Number(start[2]) - 1 : 0);
      const endMonth = Number(end[1]) * 12 + (end[2] ? Number(end[2]) - 1 : 0);
      const inclusiveEnd = end[2] ? endMonth : endMonth + 11;
      return inclusiveEnd >= startMonth ? ([startMonth, inclusiveEnd] as const) : null;
    })
    .filter((span): span is readonly [number, number] => !!span)
    .sort((left, right) => left[0] - right[0]);
  if (spans.length === 0) return null;
  let totalMonths = 0;
  let [start, end] = spans[0];
  for (const span of spans.slice(1)) {
    if (span[0] <= end + 1) end = Math.max(end, span[1]);
    else {
      totalMonths += end - start + 1;
      [start, end] = span;
    }
  }
  totalMonths += end - start + 1;
  // Whole years, rounded down: the profile stores an Int and the form asks for
  // a count of years. A decimal here would make the CV import fail on save.
  return Math.floor(totalMonths / 12);
}
