/**
 * Two things a CV states in a line or two that the section reader does not
 * look for: the language certificates with their score, and the web profiles
 * (LinkedIn, GitHub, a personal site).
 *
 * Both read only what is written: a certificate without its test name, or a
 * site without an address, is not guessed.
 */

export type FoundCertification = {
  /** The language the certificate is about, as the profile names it. */
  language: string;
  name: string;
  score: string;
};

const CEFR = String.raw`[ABC][12]`;

/** Each test, the language it certifies, and what its result looks like. The
 * name is the one the profile's certificate list uses. */
const CERTIFICATION_RULES: { name: string; language: string; pattern: RegExp }[] = [
  { name: "TOEIC", language: "Anglais", pattern: /\bTOEIC\b[^\d\n]{0,25}?(\d{3})\b/i },
  { name: "TOEFL iBT", language: "Anglais", pattern: /\bTOEFL(?:\s*iBT)?\b[^\d\n]{0,25}?(\d{2,3})\b/i },
  { name: "IELTS", language: "Anglais", pattern: /\bIELTS\b[^\d\n]{0,25}?(\d(?:[.,]\d)?)(?!\d)/i },
  {
    name: "Cambridge English",
    language: "Anglais",
    pattern: new RegExp(String.raw`\b(?:Cambridge(?:\s+English)?[^\n]{0,20}?\b(${CEFR}(?:\s+(?:First|Advanced|Proficiency))?|FCE|CAE|CPE)|\b(FCE|CAE|CPE)\b)`, "i"),
  },
  { name: "Linguaskill", language: "Anglais", pattern: new RegExp(String.raw`\bLinguaskill\b[^\n]{0,20}?\b(${CEFR}|\d{3})\b`, "i") },
  { name: "Duolingo English Test", language: "Anglais", pattern: /\bDuolingo(?:\s+English\s+Test)?\b[^\d\n]{0,20}?(\d{2,3})\b/i },
  { name: "Bright", language: "Anglais", pattern: /\bBright(?:\s+(?:Language|English))?\b[^\d\n]{0,20}?(\d(?:[.,]\d{1,2})?)(?!\d)/ },
  { name: "DELE", language: "Espagnol", pattern: new RegExp(String.raw`\bDELE\b[^\n]{0,10}?\b(${CEFR})\b`, "i") },
  { name: "SIELE", language: "Espagnol", pattern: /\bSIELE\b[^\d\n]{0,20}?(\d{3,4})\b/i },
  { name: "Goethe-Zertifikat", language: "Allemand", pattern: new RegExp(String.raw`\bGoethe(?:-Zertifikat)?\b[^\n]{0,10}?\b(${CEFR})\b`, "i") },
  { name: "TestDaF", language: "Allemand", pattern: /\bTestDaF\b[^\n]{0,10}?\b((?:TDN\s*)?[345])\b/i },
  { name: "CILS", language: "Italien", pattern: new RegExp(String.raw`\bCILS\b[^\n]{0,10}?\b(${CEFR}|UNO|DUE|TRE|QUATTRO)\b`, "i") },
  { name: "DELF / DALF", language: "Français", pattern: new RegExp(String.raw`\b(?:DELF|DALF)\b[^\n]{0,10}?\b(${CEFR})\b`, "i") },
  { name: "TCF", language: "Français", pattern: /\bTCF\b[^\d\n]{0,20}?(\d{3})\b/i },
  { name: "HSK", language: "Mandarin", pattern: /\bHSK\s*(?:niveau|level)?\s*([1-9])\b/i },
  { name: "JLPT", language: "Japonais", pattern: /\bJLPT\b[^\n]{0,10}?\b(N[1-5])\b/i },
  { name: "TOPIK", language: "Coréen", pattern: /\bTOPIK\b[^\d\n]{0,15}?([1-6])\b/i },
];

/** The certificates a text names with their result: "TOEIC 945", "IELTS 7.5". */
export function certificationsIn(text: string): FoundCertification[] {
  const found: FoundCertification[] = [];
  for (const { name, language, pattern } of CERTIFICATION_RULES) {
    const match = text.match(pattern);
    if (!match) continue;
    const score = (match.slice(1).find(Boolean) ?? "").replace(",", ".").replace(/\s+/g, " ").trim();
    if (score) found.push({ language, name, score: name === "HSK" ? `HSK ${score}` : score });
  }
  return found;
}

export type ProfileLinks = { linkedinUrl: string | null; githubUrl: string | null; portfolioUrl: string | null };

const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[\p{L}\d\-_%.]+\/?/iu;
const GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z\d-]+(?:\/[\w.-]+)?\/?/i;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s,;|)]+|\b[a-z\d-]+(?:\.[a-z\d-]+)*\.(?:fr|com|io|dev|me|net|org|site|xyz|eu|app|page|design|art)(?:\/[^\s,;|)]*)?/gi;
const NOT_A_PORTFOLIO = /linkedin\.com|github\.com|gitlab\.com|@|gmail\.|outlook\.|hotmail\.|yahoo\.|icloud\./i;

const absolute = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`).replace(/[.,;:)\]]+$/, "").replace(/\/$/, "");

/**
 * The person's web profiles: LinkedIn and GitHub anywhere in the CV (a GitHub
 * address with a repository keeps only the account), a personal site only
 * from the header lines, where contact details are written: further down an
 * address is more likely a project's or an employer's.
 */
export function profileLinksIn(text: string, headerLines: string[]): ProfileLinks {
  const linkedin = text.match(LINKEDIN_RE)?.[0];
  const github = text.match(GITHUB_RE)?.[0];
  const githubAccount = github?.match(/github\.com\/([A-Za-z\d-]+)/i)?.[1];
  // Emails out first: "camille@ecole.fr" holds a domain, not a site.
  const header = headerLines.join("\n").replace(/\S+@\S+/g, " ");
  const portfolio = [...header.matchAll(URL_RE)]
    .map((match) => match[0])
    .find((url) => !NOT_A_PORTFOLIO.test(url) && !/^\d/.test(url) && url.includes("."));
  return {
    linkedinUrl: linkedin ? absolute(linkedin) : null,
    githubUrl: githubAccount ? `https://github.com/${githubAccount}` : null,
    portfolioUrl: portfolio ? absolute(portfolio) : null,
  };
}
