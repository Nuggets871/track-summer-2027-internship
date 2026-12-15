import { readdir, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCvWithRules } from "../../src/lib/cv-local-parser";
import type { ParsedCvData } from "../../src/lib/cv-parsed-data";
import { isOngoingEnd } from "../../src/lib/entry-dates";
import { canonicalLanguage } from "../../src/lib/language-names";
import { normalizeSkillList } from "../../src/lib/skill-normalization";
import { toEducation, toExperience, toProject } from "../../src/lib/profile-entries";

type Entry = Record<string, unknown>;
type ResultRow = { field: string; expected: unknown; actual: unknown; status: string; correct: boolean };

// CV_FIXTURES points at another folder of cases, such as fixtures-private/.
const root = process.env.CV_FIXTURES ? resolve(process.env.CV_FIXTURES) : fileURLToPath(new URL("./fixtures/", import.meta.url));
// --reference <dossier> compares with <dossier>/<cas>.json (a model's reading,
// say) instead of each case's expected.json.
const referenceFlag = process.argv.indexOf("--reference");
const referenceDir = referenceFlag > -1 ? resolve(process.argv[referenceFlag + 1]) : null;
// --actual <dossier> scores the readings saved in <dossier>/<cas>.json (the
// model's, say) instead of the rules' reading.
const actualFlag = process.argv.indexOf("--actual");
const actualDir = actualFlag > -1 ? resolve(process.argv[actualFlag + 1]) : null;
const optionNames = new Set(["--reference", "--actual"]);
const caseArguments = process.argv.slice(2).filter((_, index, all) => !optionNames.has(all[index]) && !optionNames.has(all[index - 1]));
const ignoredWords = new Set([
  "a", "an", "and", "as", "at", "by", "de", "des", "du", "en", "for", "from", "in", "la", "le", "les",
  "of", "on", "or", "par", "pour", "the", "to", "un", "une", "with", "et", "au", "aux", "d", "l",
]);

function fold(value: string, accents = true) {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u2018\u2019`]/g, "'")
    // A department number after a place, "Lyon (69)", is a detail of layout.
    .replace(/\s*\(\d{2,3}\)/g, "")
    .replace(/\/$/, "");
  return (accents ? normalized.replace(/[\u0300-\u036f]/g, "") : normalized)
    .toLocaleLowerCase("fr-FR")
    .replace(/\s+/g, " ")
    .trim();
}

/** A French number however it is written: "06 12..." and "+33612...". */
const phoneDigits = (value: string) => value.replace(/\D/g, "").replace(/^0(?=\d{9}$)/, "33");

function scalarEqual(expected: unknown, actual: unknown, field: string) {
  if (expected == null || actual == null) return { equal: expected == null && actual == null, lenient: false };
  // A link with or without its scheme or its "www." is the same page.
  if (/url$/i.test(field) && typeof expected === "string" && typeof actual === "string") {
    const bare = (value: string) => value.toLowerCase().replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/$/, "");
    return { equal: bare(expected) === bare(actual), lenient: false };
  }
  if (field === "phone" && typeof expected === "string" && typeof actual === "string") {
    return { equal: phoneDigits(expected) === phoneDigits(actual), lenient: false };
  }
  // A town read without its country or street still places the person.
  if ((field === "location" || field === "fieldOfStudy") && typeof expected === "string" && typeof actual === "string") {
    const plain = (value: string) => fold(value).replace(/\s*&\s*/g, " and ").replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
    const [left, right] = [plain(expected), plain(actual)];
    if (left !== right && (left.includes(right) || right.includes(left))) return { equal: true, lenient: true };
  }
  if (typeof expected === "string" && typeof actual === "string") {
    const mayBeLenient = ["headline", "fieldOfStudy", "summary"].includes(field);
    const whitespaceNormalizedExpected = expected.replace(/\s+/g, " ").trim();
    const whitespaceNormalizedActual = actual.replace(/\s+/g, " ").trim();
    const sameIgnoringCase = fold(expected, false) === fold(actual, false);
    if (sameIgnoringCase) {
      return { equal: true, lenient: mayBeLenient && whitespaceNormalizedExpected !== whitespaceNormalizedActual };
    }
    const sameIgnoringAccents = mayBeLenient && fold(expected) === fold(actual);
    return { equal: sameIgnoringAccents, lenient: sameIgnoringAccents };
  }
  return { equal: expected === actual, lenient: false };
}

function stringSet(values: unknown) {
  return new Set((Array.isArray(values) ? values : []).filter((item): item is string => typeof item === "string").map((item) => fold(item)));
}

function arrayMetrics(expected: unknown, actual: unknown) {
  const expectedSet = stringSet(expected);
  const actualSet = stringSet(actual);
  let intersection = 0;
  for (const item of actualSet) if (expectedSet.has(item)) intersection += 1;
  const precision = actualSet.size ? intersection / actualSet.size : expectedSet.size === 0 ? 1 : 0;
  const recall = expectedSet.size ? intersection / expectedSet.size : actualSet.size === 0 ? 1 : 0;
  return { precision, recall, equal: precision === 1 && recall === 1 };
}

function significantWords(value: string) {
  return fold(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((word) => word.length > 1 && !ignoredWords.has(word));
}

function dice(expected: string[], actual: string[]) {
  const left = new Set(expected);
  const right = new Set(actual);
  if (!left.size && !right.size) return 1;
  let common = 0;
  for (const word of left) if (right.has(word)) common += 1;
  return (2 * common) / (left.size + right.size);
}

function descriptionEqual(expected: unknown, actual: unknown) {
  if (expected == null || actual == null) return expected == null && actual == null;
  const left = String(expected).slice(0, 80);
  const right = String(actual).slice(0, 80);
  const expectedWords = significantWords(left);
  const actualWords = significantWords(right);
  const firstEight = expectedWords.slice(0, 8);
  const containsKeyWords = firstEight.every((word) => actualWords.includes(word));
  return containsKeyWords || dice(expectedWords, actualWords) >= 0.8;
}

/** How many items of a list (missions, highlights) were read, one by one:
 * an item counts when its wording matches one of the other side. */
function itemMetrics(expected: unknown, actual: unknown) {
  const left = Array.isArray(expected) ? expected.map(String) : [];
  const right = Array.isArray(actual) ? actual.map(String) : [];
  const found = left.filter((item) => right.some((other) => descriptionEqual(item, other))).length;
  const kept = right.filter((item) => left.some((other) => descriptionEqual(other, item))).length;
  const precision = right.length ? kept / right.length : left.length ? 0 : 1;
  const recall = left.length ? found / left.length : right.length ? 0 : 1;
  return { precision, recall, equal: precision === 1 && recall === 1 };
}

/** Both readings in the profile's shape: a legacy paragraph becomes its list
 * of items, and an end written as "today" becomes null. */
function normalized(data: ParsedCvData): ParsedCvData {
  const end = (value: string | null) => (value && isOngoingEnd(value) ? null : value);
  const dated = <T extends { endDate: string | null }>(entry: T) => ({ ...entry, endDate: end(entry.endDate) });
  return {
    ...data,
    skills: normalizeSkillList(data.skills),
    languages: data.languages.map((entry) => ({ ...entry, language: canonicalLanguage(entry.language) })),
    experiences: data.experiences.map((entry) => toExperience(entry)).filter((entry) => entry !== null).map(dated),
    educationHistory: data.educationHistory
      .map((entry) => {
        const converted = toEducation(entry);
        // A reference written before levels were read says nothing on them.
        if (converted && !("level" in entry)) delete (converted as Partial<typeof converted>).level;
        return converted;
      })
      .filter((entry) => entry !== null)
      .map(dated),
    projects: data.projects.map((entry) => toProject(entry)).filter((entry) => entry !== null).map(dated)
      .map((entry) => ({ ...entry, technologies: normalizeSkillList(entry.technologies) })),
  };
}

function namesFor(item: Entry, kind: string) {
  if (kind === "experiences") return [item.title, item.company].filter((value): value is string => typeof value === "string");
  if (kind === "educationHistory") return [item.institution, item.degree].filter((value): value is string => typeof value === "string");
  if (kind === "projects") return [item.name].filter((value): value is string => typeof value === "string");
  return [item.language].filter((value): value is string => typeof value === "string");
}

function datesFor(item: Entry, kind: string) {
  return kind === "experiences" || kind === "educationHistory" ? [item.startDate ?? null, item.endDate ?? null] : [];
}

function exactNameMatch(expected: Entry, actual: Entry, kind: string) {
  const actualNames = new Set(namesFor(actual, kind).map((name) => fold(name)));
  return namesFor(expected, kind).some((name) => actualNames.has(fold(name)));
}

function dateMatch(expected: Entry, actual: Entry, kind: string) {
  const left = datesFor(expected, kind);
  if (!left.length) return true;
  const right = datesFor(actual, kind);
  return left.every((value, index) => scalarEqual(value, right[index], "date").equal);
}

function matchEntries(expected: Entry[], actual: Entry[], kind: string) {
  const candidates: { expectedIndex: number; actualIndex: number; weight: number }[] = [];
  expected.forEach((left, expectedIndex) => actual.forEach((right, actualIndex) => {
    if (!exactNameMatch(left, right, kind)) return;
    const positionalWeight = 1 / (1 + Math.abs(expectedIndex - actualIndex));
    const dateWeight = dateMatch(left, right, kind) ? 1 : 0.5;
    candidates.push({ expectedIndex, actualIndex, weight: positionalWeight * dateWeight });
  }));
  candidates.sort((a, b) => b.weight - a.weight || a.expectedIndex - b.expectedIndex || a.actualIndex - b.actualIndex);
  const pairedExpected = new Set<number>();
  const pairedActual = new Set<number>();
  const pairs: [number, number][] = [];
  for (const candidate of candidates) {
    if (pairedExpected.has(candidate.expectedIndex) || pairedActual.has(candidate.actualIndex)) continue;
    pairedExpected.add(candidate.expectedIndex);
    pairedActual.add(candidate.actualIndex);
    pairs.push([candidate.expectedIndex, candidate.actualIndex]);
  }
  return {
    pairs,
    missing: expected.map((_, index) => index).filter((index) => !pairedExpected.has(index)),
    extra: actual.map((_, index) => index).filter((index) => !pairedActual.has(index)),
  };
}

function printable(value: unknown) {
  if (value === undefined) return "(absent)";
  if (value === null) return "null";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 96 ? `${text.slice(0, 93)}...` : text;
}

function addObjectRows(rows: ResultRow[], field: string, expected: Entry[], actual: Entry[], keys: string[]) {
  rows.push({
    field: `${field}.count`, expected: expected.length, actual: actual.length,
    status: expected.length === actual.length ? "OK" : "FAUX", correct: expected.length === actual.length,
  });
  const { pairs, missing, extra } = matchEntries(expected, actual, field);
  for (const [expectedIndex, actualIndex] of pairs) {
    for (const key of keys) {
      // An older reference without this field says nothing about it.
      if (!(key in expected[expectedIndex])) continue;
      const left = expected[expectedIndex][key];
      const right = actual[actualIndex][key];
      const listKey = key === "missions" || key === "highlights";
      const equal = listKey ? itemMetrics(left, right).equal
        : key === "technologies" ? arrayMetrics(left, right).equal
          : key === "language" || key === "institution" || key === "degree" || key === "title" || key === "company" || key === "name"
            ? scalarEqual(left, right, `${field}.${key}`).equal
            : scalarEqual(left, right, key).equal;
      const metrics = key === "technologies" ? arrayMetrics(left, right) : listKey ? itemMetrics(left, right) : null;
      const status = equal
        ? "OK"
        : metrics
          ? `FAUX (P ${percent(metrics.precision)}, R ${percent(metrics.recall)})`
          : left == null && right != null || left != null && right == null ? "MANQUANT" : "FAUX";
      rows.push({ field: `${field}[${expectedIndex + 1}].${key}`, expected: left, actual: right, status, correct: equal });
    }
  }
  for (const index of missing) {
    for (const key of keys) {
      rows.push({ field: `${field}[${index + 1}].${key}`, expected: expected[index][key], actual: null, status: "MANQUANT", correct: false });
    }
  }
  for (const index of extra) {
    for (const key of keys) {
      rows.push({ field: `${field}[extra ${index + 1}].${key}`, expected: null, actual: actual[index][key], status: "FAUX, en trop", correct: false });
    }
  }
}

function percent(value: number) {
  return `${(value * 100).toFixed(0)}%`;
}

function addSimpleRows(rows: ResultRow[], expected: ParsedCvData, actual: ParsedCvData) {
  const objectFields = new Set(["experiences", "educationHistory", "projects", "languages"]);
  const arrayFields = new Set(["skills"]);
  for (const [field, expectedValue] of Object.entries(expected)) {
    if (objectFields.has(field) || arrayFields.has(field)) continue;
    // An import counts the years from the dated jobs (profile-from-cv.ts):
    // the reader's own figure is never used.
    if (field === "yearsOfExperience") continue;
    // The summary is free text: its first words decide, like an item's.
    if (field === "summary") {
      const equal = descriptionEqual(expectedValue, (actual as unknown as Entry).summary);
      rows.push({ field, expected: expectedValue, actual: actual.summary, status: equal ? "OK" : "FAUX", correct: equal });
      continue;
    }
    const actualValue = (actual as unknown as Entry)[field];
    const comparison = scalarEqual(expectedValue, actualValue, field);
    const missing = expectedValue == null && actualValue != null || expectedValue != null && actualValue == null;
    rows.push({
      field,
      expected: expectedValue,
      actual: actualValue,
      status: comparison.equal ? comparison.lenient ? "LENIENT" : "OK" : missing ? "MANQUANT" : "FAUX",
      correct: comparison.equal,
    });
  }

  const skillMetrics = arrayMetrics(expected.skills, actual.skills);
  rows.push({
    field: "skills",
    expected: expected.skills,
    actual: actual.skills,
    status: skillMetrics.equal ? "OK (P 100%, R 100%)" : `FAUX (P ${percent(skillMetrics.precision)}, R ${percent(skillMetrics.recall)})`,
    correct: skillMetrics.equal,
  });

  addObjectRows(rows, "languages", expected.languages as unknown as Entry[], actual.languages as unknown as Entry[], ["language", "level"]);
  addObjectRows(rows, "experiences", expected.experiences as unknown as Entry[], actual.experiences as unknown as Entry[], ["title", "company", "startDate", "endDate", "missions"]);
  addObjectRows(rows, "educationHistory", expected.educationHistory as unknown as Entry[], actual.educationHistory as unknown as Entry[], ["institution", "degree", "startDate", "endDate", "highlights", "level"]);
  addObjectRows(rows, "projects", expected.projects as unknown as Entry[], actual.projects as unknown as Entry[], ["name", "organization", "highlights", "technologies", "url", "repositoryUrl"]);
}

function printTable(rows: ResultRow[]) {
  const headers = ["champ", "attendu", "obtenu", "statut"];
  const values = rows.map((row) => [row.field, printable(row.expected), printable(row.actual), row.status]);
  const widths = headers.map((header, index) => Math.min(42, Math.max(header.length, ...values.map((row) => row[index].length))));
  const formatRow = (row: string[]) => `| ${row.map((cell, index) => cell.slice(0, widths[index]).padEnd(widths[index])).join(" | ")} |`;
  console.log(formatRow(headers));
  console.log(`|-${widths.map((width) => "-".repeat(width)).join("-|-" )}-|`);
  for (const row of values) console.log(formatRow(row));
}

async function main() {
  const available = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const requested = caseArguments;
  const referenced = referenceDir ? new Set((await readdir(referenceDir)).map((file) => file.replace(/\.json$/, ""))) : null;
  const cases = requested.length ? requested : available.filter((name) => !referenced || referenced.has(name));
  const invalid = cases.filter((name) => !available.includes(name));
  if (invalid.length) {
    console.error(`Cas inconnu: ${invalid.join(", ")}. Cas disponibles: ${available.join(", ")}`);
    process.exitCode = 2;
    return;
  }

  let totalCorrect = 0;
  let totalFields = 0;
  let hasFailure = false;
  for (const name of cases) {
    const folder = join(root, name);
    const [rawText, expectedJson] = await Promise.all([
      readFile(resolve(folder, "cv.txt"), "utf8"),
      readFile(referenceDir ? join(referenceDir, `${name}.json`) : resolve(folder, "expected.json"), "utf8"),
    ]);
    const expected = normalized(JSON.parse(expectedJson) as ParsedCvData);
    const actual = normalized(actualDir
      ? JSON.parse(await readFile(join(actualDir, `${name}.json`), "utf8")) as ParsedCvData
      : parseCvWithRules(rawText));
    const rows: ResultRow[] = [];
    addSimpleRows(rows, expected, actual);
    const correct = rows.filter((row) => row.correct).length;
    const score = rows.length ? correct / rows.length : 1;
    totalCorrect += correct;
    totalFields += rows.length;
    if (score < 1) hasFailure = true;

    console.log(`\n${name}`);
    printTable(rows);
    const missing = rows.filter((row) => row.status === "MANQUANT").length;
    const wrong = rows.filter((row) => !row.correct && row.status !== "MANQUANT").length;
    console.log(`Score: ${percent(score)} (${correct}/${rows.length}), manquants: ${missing}, faux: ${wrong}`);
    const incorrectFields = rows.filter((row) => !row.correct).map((row) => row.field);
    console.log(`Champs faux: ${incorrectFields.length ? incorrectFields.join(", ") : "aucun"}`);
  }
  console.log(`\nGLOBAL: ${percent(totalFields ? totalCorrect / totalFields : 1)} (${totalCorrect}/${totalFields})`);
  process.exitCode = hasFailure ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
