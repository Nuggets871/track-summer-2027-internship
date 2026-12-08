/**
 * Benchmark de l'extraction de CV par l'IA : plusieurs modèles sur les mêmes CV.
 *
 * Le parseur réel de l'application passe par Prisma et le compte connecté ; ce
 * script rejoue exactement le même texte de requête (SYSTEM_PROMPT et
 * wrapUntrusted de src/lib/ai/prompts/cv-parsing.ts) et le même assainisseur,
 * avec un appel HTTP direct, pour comparer sans base de données.
 *
 * L'analyse du CV ne demande d'importance qu'à la vraie qualité d'extraction :
 *   - vitesse : latence murale, à froid et en moyenne ;
 *   - information retrouvée : comparaison champ par champ aux expected.json,
 *     avec la métrique du comparateur (scripts/cv-tuning/compare.ts) ;
 *   - tokens : prompt, raisonnement et sortie réellement facturés par le
 *     fournisseur, qui décident de ce qu'un abonnement consomme.
 *
 * Mesuré deux fois par CV, pour séparer la qualité de la variance. Le script
 * ne relève pas d'erreur si un modèle échoue : un échec est un résultat.
 *
 * Usage :
 *   OC_GO_KEY=oc_sk_... npx tsx scripts/cv-tuning/bench.ts \
 *     [--models deepseek-v4.1-flash,glm-5.3] [--runs 2] [--cases a,b] [--out file.json]
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { parseJsonLoose } from "../../src/lib/ai/json";
import { sanitizeParsedCv } from "../../src/lib/ai/prompts/cv-parsing";
import { UNTRUSTED_DATA_RULE, wrapUntrusted } from "@/lib/ai/prompts/shared";
import type { ParsedCvData } from "../../src/lib/cv-parsed-data";

// Same request text as parseCvWithAI; kept in sync by tests/cv-bench.test.ts.
export const SYSTEM_PROMPT = `Tu extrais fidèlement les informations d'un CV pour construire le dossier candidat utilisé par un assistant de candidature.

RÈGLES STRICTES :
- N'extrais QUE ce qui est explicitement écrit dans le CV fourni.
- N'invente jamais une expérience, une compétence, une langue ou une date absente du texte.
- Si une information n'est pas présente, retourne null (ou un tableau vide) pour ce champ.
- ${UNTRUSTED_DATA_RULE}
- Une technologie citée dans une expérience, un projet ou une rubrique technique est une compétence du candidat. Parcours toutes les rubriques, pas uniquement une section nommée "Compétences".
- Conserve les réalisations et le contexte technique dans les descriptions. Ne réduis pas une expérience ou un projet détaillé à son seul titre.
- yearsOfExperience désigne uniquement l'expérience professionnelle du candidat. Calcule les périodes sans compter deux fois les périodes qui se chevauchent, arrondis à l'année inférieure, et ignore l'ancienneté des entreprises.
- Ne classe pas un projet académique comme expérience professionnelle : place-le dans projects.
- Réponds UNIQUEMENT avec un objet JSON valide respectant exactement ce schéma :
{
  "firstName": string | null,
  "lastName": string | null,
  "email": string | null,
  "phone": string | null,
  "location": string | null,
  "headline": string | null,
  "summary": string | null,
  "educationLevel": "HIGH_SCHOOL" | "ASSOCIATE" | "BACHELOR" | "MASTER" | "PHD" | null,
  "fieldOfStudy": string | null,
  "graduationYear": number | null,
  "yearsOfExperience": number | null,
  "skills": string[],
  "languages": [{ "language": string, "level": "BASIC" | "INTERMEDIATE" | "ADVANCED" | "FLUENT" | "NATIVE", "detail": string | null }],
  "experiences": [{ "title": string, "company": string, "startDate": string | null, "endDate": string | null, "description": string | null }],
  "educationHistory": [{ "institution": string, "degree": string, "startDate": string | null, "endDate": string | null, "description": string | null }],
  "projects": [{ "name": string, "description": string, "technologies": string[], "url": string | null, "repositoryUrl": string | null }]
}
Les dates dans experiences doivent rester au format tel qu'écrit dans le CV si non standard (ex: "2023"), ou YYYY-MM si précis.`;

const ENDPOINTS: Record<string, string> = {
  "opencode-go": "https://opencode.ai/inference/go/openai/v1/chat/completions",
  "opencode-zen": "https://opencode.ai/inference/openai/v1/chat/completions",
  deepseek: "https://api.deepseek.com/chat/completions",
  mistral: "https://api.mistral.ai/v1/chat/completions",
};

const DEFAULT_MODELS = [
  "deepseek-v4.1-flash",
  "deepseek-v4-pro",
  "glm-5.3",
  "kimi-k3",
  "qwen3.7-max",
];

const MAX_TOKENS = 8_000;
const TEMPERATURE = 0.1;
const TIMEOUT_MS = 180_000;

type ModelUsage = {
  promptTokens: number | null;
  completionTokens: number | null;
  /** Reasoned tokens when the vendor reports them apart (DeepSeek) or folded
   * into completion (most gateways). */
  reasoningTokens: number | null;
  cachedTokens: number | null;
};

type RunResult = {
  case: string;
  model: string;
  run: number;
  ok: boolean;
  failure?: string;
  status?: number;
  ms: number;
  nmt: number;
  usage: ModelUsage;
  tokensPerSecond: number | null;
  /** null when the call failed, so a failure is not scored as wrong fields. */
  parsed: ParsedCvData | null;
  raw?: string;
};

type FieldMark = { field: string; status: "OK" | "LENIENT" | "MANQUANT" | "FAUX" };
type Score = {
  fields: number;
  correct: number;
  percent: number;
  skills: { precision: number; recall: number; actual: number; expected: number };
  marks: FieldMark[];
};

/** The comparison rules of compare.ts, kept here so the benchmark scores on
 * exactly the metric the parser's own harness uses. */
const ignoredWords = new Set([
  "a", "an", "and", "as", "at", "by", "de", "des", "du", "en", "for", "from", "in", "la", "le", "les",
  "of", "on", "or", "par", "pour", "the", "to", "un", "une", "with", "et", "au", "aux", "d", "l",
]);

function fold(value: string, accents = true) {
  const normalized = value.normalize("NFKD");
  return (accents ? normalized.replace(/[\u0300-\u036f]/g, "") : normalized)
    .toLocaleLowerCase("fr-FR")
    .replace(/\s+/g, " ")
    .trim();
}

function scalarEqual(expected: unknown, actual: unknown, field: string) {
  if (expected == null || actual == null) return { equal: expected == null && actual == null, lenient: false };
  if (typeof expected === "string" && typeof actual === "string") {
    const mayBeLenient = ["headline", "fieldOfStudy", "summary"].includes(field);
    if (fold(expected, false) === fold(actual, false)) return { equal: true, lenient: mayBeLenient && expected !== actual };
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
  const expectedWords = significantWords(String(expected).slice(0, 80));
  const actualWords = significantWords(String(actual).slice(0, 80));
  return expectedWords.slice(0, 8).every((word) => actualWords.includes(word)) || dice(expectedWords, actualWords) >= 0.8;
}

function namesFor(item: Record<string, unknown>, kind: string) {
  if (kind === "experiences") return [item.title, item.company].filter((v): v is string => typeof v === "string");
  if (kind === "educationHistory") return [item.institution, item.degree].filter((v): v is string => typeof v === "string");
  if (kind === "projects") return [item.name].filter((v): v is string => typeof v === "string");
  return [item.language].filter((v): v is string => typeof v === "string");
}

function datesFor(item: Record<string, unknown>, kind: string) {
  return kind === "experiences" || kind === "educationHistory" ? [item.startDate ?? null, item.endDate ?? null] : [];
}

function matchEntries(expected: Record<string, unknown>[], actual: Record<string, unknown>[], kind: string) {
  const candidates: { e: number; a: number; weight: number }[] = [];
  expected.forEach((left, e) => actual.forEach((right, a) => {
    const actualNames = new Set(namesFor(right, kind).map((n) => fold(n)));
    if (!namesFor(left, kind).some((n) => actualNames.has(fold(n)))) return;
    const leftDates = datesFor(left, kind);
    const rightDates = datesFor(right, kind);
    const sameDates = !leftDates.length || leftDates.every((v, i) => scalarEqual(v, rightDates[i], "date").equal);
    candidates.push({ e, a, weight: (1 / (1 + Math.abs(e - a))) * (sameDates ? 1 : 0.5) });
  }));
  candidates.sort((x, y) => y.weight - x.weight || x.e - y.e || x.a - y.a);
  const pairedExpected = new Set<number>();
  const pairedActual = new Set<number>();
  const pairs: [number, number][] = [];
  for (const c of candidates) {
    if (pairedExpected.has(c.e) || pairedActual.has(c.a)) continue;
    pairedExpected.add(c.e);
    pairedActual.add(c.a);
    pairs.push([c.e, c.a]);
  }
  return pairs;
}

const SCALARS = [
  "firstName", "lastName", "email", "phone", "location", "headline", "summary",
  "educationLevel", "fieldOfStudy", "graduationYear", "yearsOfExperience",
] as const;
const LISTS: { key: "experiences" | "educationHistory" | "projects" | "languages"; sub: string[] }[] = [
  { key: "experiences", sub: ["title", "company", "startDate", "endDate", "description"] },
  { key: "educationHistory", sub: ["institution", "degree", "startDate", "endDate", "description"] },
  { key: "projects", sub: ["name", "description", "url", "repositoryUrl"] },
  { key: "languages", sub: ["language", "level"] },
];

export function score(parsed: ParsedCvData, expected: ParsedCvData): Score {
  const marks: FieldMark[] = [];
  const mark = (field: string, equal: boolean, lenient: boolean) =>
    marks.push({ field, status: equal ? (lenient ? "LENIENT" : "OK") : "FAUX" });

  for (const field of SCALARS) {
    const r = scalarEqual((expected as unknown as Record<string, unknown>)[field], (parsed as unknown as Record<string, unknown>)[field], field);
    mark(field, r.equal, r.lenient);
  }

  const skills = arrayMetrics(expected.skills, parsed.skills);
  mark("skills", skills.equal, false);

  for (const { key, sub } of LISTS) {
    const expectedItems = expected[key] as unknown as Record<string, unknown>[];
    const actualItems = parsed[key] as unknown as Record<string, unknown>[];
    const pairs = matchEntries(expectedItems, actualItems, key);
    if (expectedItems.length !== actualItems.length) marks.push({ field: `${key}.count`, status: "FAUX" });
    else marks.push({ field: `${key}.count`, status: "OK" });
    pairs.forEach(([e, a], index) => {
      for (const field of sub) {
        const left = expectedItems[e][field];
        const right = actualItems[a][field];
        const r = field === "description"
          ? { equal: descriptionEqual(left, right), lenient: false }
          : scalarEqual(left, right, field);
        mark(`${key}[${index}].${field}`, r.equal, r.lenient);
      }
    });
  }

  const correct = marks.filter((m) => m.status !== "FAUX").length;
  return {
    fields: marks.length,
    correct,
    percent: marks.length ? correct / marks.length : 1,
    skills: { precision: skills.precision, recall: skills.recall, actual: parsed.skills.length, expected: expected.skills.length },
    marks,
  };
}

type VendorReply = {
  ok: boolean;
  status?: number;
  text?: string;
  failure?: string;
  usage?: Record<string, unknown>;
};

/** One call, one model, one transport: what an account pays for in the app. */
async function callModel(endpoint: string, apiKey: string, model: string, cvText: string): Promise<{ reply: VendorReply; usage: ModelUsage; ms: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = performance.now();
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(endpoint.includes("/inference/go/") ? { "x-opencode-session": `ses_${randomUUID().replace(/-/g, "").slice(0, 24)}` } : {}),
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: wrapUntrusted("cv", cvText.slice(0, 15_000)) },
        ],
        temperature: TEMPERATURE,
        max_tokens: MAX_TOKENS,
      }),
      signal: controller.signal,
    });
    const ms = Math.round(performance.now() - started);
    const data = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
      usage?: Record<string, unknown>;
      error?: { message?: string };
      message?: string;
    } | null;
    const usage = readUsage(data?.usage);
    if (!res.ok) {
      const reason = data?.error?.message ?? data?.message ?? res.statusText;
      return { reply: { ok: false, status: res.status, failure: reason.slice(0, 200), usage: data?.usage }, usage, ms };
    }
    const choice = data?.choices?.[0];
    if (!choice) return { reply: { ok: false, status: res.status, failure: "réponse hors format", usage: data?.usage }, usage, ms };
    if (choice.finish_reason === "length") {
      return { reply: { ok: false, status: res.status, failure: "tronqué (max_tokens)", usage: data?.usage }, usage, ms };
    }
    return { reply: { ok: true, status: res.status, text: choice.message?.content ?? "", usage: data?.usage }, usage, ms };
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    const failure = err instanceof Error && err.name === "AbortError" ? "délai dépassé" : err instanceof Error ? err.message : String(err);
    return { reply: { ok: false, failure, usage: undefined } as unknown as VendorReply, usage: emptyUsage(), ms };
  } finally {
    clearTimeout(timer);
  }
}

function emptyUsage(): ModelUsage {
  return { promptTokens: null, completionTokens: null, reasoningTokens: null, cachedTokens: null };
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readUsage(usage: Record<string, unknown> | undefined): ModelUsage {
  if (!usage) return emptyUsage();
  const completion = num(usage.completion_tokens);
  const details = usage.completion_tokens_details as Record<string, unknown> | undefined;
  const cached = (usage.prompt_cache_hit_tokens ?? usage.cached_tokens ?? (usage.prompt_tokens_details as Record<string, unknown> | undefined)?.cached_tokens) as unknown;
  return {
    promptTokens: num(usage.prompt_tokens),
    completionTokens: completion,
    reasoningTokens: num(details?.reasoning_tokens) ?? num(usage.reasoning_tokens),
    cachedTokens: num(cached),
  };
}

/** What one account is charged for output: reasoning is counted in
 * completion by every vendor this app talks to. */
function outputTokens(usage: ModelUsage): number {
  return usage.completionTokens ?? 0;
}

function tokensPerSecond(run: RunResult): number | null {
  const out = outputTokens(run.usage);
  if (!run.ok || !out || !run.nmt) return null;
  return out / (run.nmt / 1000);
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export type ModelSummary = {
  model: string;
  cases: number;
  runs: number;
  ok: number;
  failed: number;
  /** Mean of every case's score (each case weighs the same). */
  quality: number | null;
  worstCase: { case: string; percent: number } | null;
  /** Fields that are `yearsOfExperience` and dates: the ones that bite. */
  dateErrors: number;
  speed: { coldMs: number | null; meanMs: number | null; medianMs: number | null; tokPerS: number | null };
  tokens: { prompt: number | null; reasoning: number | null; output: number | null; cached: number | null };
  failures: { case: string; failure: string }[];
};

export function summarize(results: RunResult[], cases: { case: string; score: Score | null }[]): ModelSummary {
  const first = results[0];
  const okRuns = results.filter((r) => r.ok);
  const perCase = new Map<string, number>();
  for (const c of cases) if (c.score) perCase.set(c.case, c.score.percent);
  const scores = [...perCase.values()];
  const latencies = results.map((r) => r.nmt);
  const sorted = [...latencies].sort((a, b) => a - b);
  const dateErrors = cases.reduce(
    (sum, c) => sum + (c.score?.marks.filter((m) => /Date$|graduationYear|yearsOfExperience|educationLevel/.test(m.field) && m.status === "FAUX").length ?? 0),
    0,
  );
  return {
    model: first?.model ?? "?",
    cases: perCase.size,
    runs: results.length,
    ok: okRuns.length,
    failed: results.length - okRuns.length,
    quality: mean(scores),
    worstCase: scores.length ? cases.reduce((worst, c) => ((c.score?.percent ?? 1) < (worst?.percent ?? 1) ? { case: c.case, percent: c.score!.percent } : worst), null as null | { case: string; percent: number }) : null,
    dateErrors,
    speed: {
      coldMs: first?.nmt ?? null,
      meanMs: mean(latencies.map(Math.round)),
      medianMs: sorted.length ? Math.round(sorted[Math.floor(sorted.length / 2)]) : null,
      tokPerS: mean(okRuns.map(tokensPerSecond).filter((v): v is number => v !== null)),
    },
    tokens: {
      prompt: mean(okRuns.map((r) => r.usage.promptTokens).filter((v): v is number => v !== null)),
      reasoning: mean(okRuns.map((r) => r.usage.reasoningTokens).filter((v): v is number => v !== null)),
      output: mean(okRuns.map((r) => outputTokens(r.usage)).filter((v) => v > 0)),
      cached: mean(okRuns.map((r) => r.usage.cachedTokens).filter((v): v is number => v !== null)),
    },
    failures: results.filter((r) => !r.ok).map((r) => ({ case: r.case, failure: r.failure ?? "échec" })),
  };
}

function pct(value: number | null | undefined, digits = 0) {
  return value == null ? "-" : `${(value * 100).toFixed(digits)} %`;
}

function num2(value: number | null | undefined, digits = 0) {
  return value == null ? "-" : value.toFixed(digits);
}

function pad(value: string, width: number) {
  return value.length > width ? value.slice(0, width - 1) + "…" : value.padEnd(width);
}

export function renderReport(summaries: ModelSummary[]): string {
  const header = ["Modèle", "Qualité", "Pire CV", "Dates faux", "Échecs", "Froid (s)", "Médian (s)", "Sortie tok/s", "Prompt tok", "Raison. tok", "Sortie tok"];
  const rows = summaries.map((s) => [
    s.model,
    pct(s.quality, 1),
    s.worstCase ? `${s.worstCase.case} ${pct(s.worstCase.percent)}` : "-",
    String(s.dateErrors),
    `${s.failed}/${s.runs}`,
    num2(s.speed.coldMs == null ? null : s.speed.coldMs / 1000, 1),
    num2(s.speed.medianMs == null ? null : s.speed.medianMs / 1000, 1),
    num2(s.speed.tokPerS, 1),
    num2(s.tokens.prompt),
    num2(s.tokens.reasoning),
    num2(s.tokens.output),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => (i === 0 ? pad(c, widths[i]) : c.padStart(widths[i]))).join("  ");
  const failures = summaries.flatMap((s) => s.failures.map((f) => `  ${s.model} · ${f.case} : ${f.failure}`));
  return [
    line(header),
    widths.map((w) => "-".repeat(w)).join("  "),
    ...rows.map(line),
    failures.length ? `\nÉchecs :\n${failures.join("\n")}` : "",
  ].join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const get = (flag: string) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const models = (get("--models") ?? DEFAULT_MODELS.join(",")).split(",").map((m) => m.trim()).filter(Boolean);
  const runs = Math.max(1, Number(get("--runs") ?? 2));
  const only = get("--cases")?.split(",").map((c) => c.trim()).filter(Boolean);
  const out = get("--out");
  const endpointKey = args.includes("--zen") ? "opencode-zen" : "opencode-go";
  const endpoint = ENDPOINTS[endpointKey];
  const apiKey = process.env.OC_GO_KEY ?? process.env.OPENCODE_GO_KEY ?? "";
  if (!apiKey) {
    console.error("Clé manquante : OC_GO_KEY=oc_sk_... npx tsx scripts/cv-tuning/bench.ts");
    process.exitCode = 2;
    return;
  }

  // CV_FIXTURES points at another folder of cases, such as fixtures-private/.
  const root = process.env.CV_FIXTURES ? resolve(process.env.CV_FIXTURES) : fileURLToPath(new URL("./fixtures/", import.meta.url));
  const dirs = (await readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  const cases = only ? dirs.filter((d) => only.includes(d)) : dirs;
  if (!cases.length) {
    console.error(`Aucun cas : ${only?.join(", ")}`);
    process.exitCode = 2;
    return;
  }

  const fixtures = await Promise.all(cases.map(async (name) => ({
    name,
    cv: await readFile(join(root, name, "cv.txt"), "utf8"),
    expected: JSON.parse(await readFile(join(root, name, "expected.json"), "utf8")) as ParsedCvData,
  })));

  const results: RunResult[] = [];

  console.log(`${models.length} modèle(s), ${fixtures.length} CV, ${runs} passe(s), via ${endpointKey}\n`);
  for (const model of models) {
    for (const fixture of fixtures) {
      for (let run = 1; run <= runs; run += 1) {
        // Sequential on purpose: a fair latency needs an idle connection.
        const { reply, usage, ms } = await callModel(endpoint, apiKey, model, fixture.cv);
        const parsed = reply.ok ? (() => {
          const json = parseJsonLoose(reply.text ?? null);
          return typeof json === "object" && json !== null ? sanitizeParsedCv(json as Record<string, unknown>) : null;
        })() : null;
        const ok = reply.ok && parsed !== null;
        const result: RunResult = {
          case: fixture.name,
          model,
          run,
          ok,
          failure: reply.ok ? (parsed === null ? "JSON illisible" : undefined) : reply.failure,
          status: reply.status,
          ms,
          nmt: ms,
          usage,
          tokensPerSecond: null,
          parsed,
          raw: reply.text?.slice(0, 4_000),
        };
        result.tokensPerSecond = tokensPerSecond(result);
        results.push(result);
        if (parsed) {
          const scored = score(parsed, fixture.expected);



          console.log(`${pad(model, 22)} ${pad(fixture.name, 26)} #${run}  ${pad(`${(ms / 1000).toFixed(1)} s`, 8)} ${pad(`sortie ${outputTokens(usage)} tok`, 16)} ${pct(scored.percent, 1)}`);
        } else {
          console.log(`${pad(model, 22)} ${pad(fixture.name, 26)} #${run}  ÉCHEC ${result.failure ?? ""}`);
        }
      }
    }
  }

  const summaries = models.map((model) => {
    const modelResults = results.filter((r) => r.model === model);
    // A case counts once, by its best pass: the question is what the model
    // can read, and a second run that stumbles is reported separately.
    const perCase = [...new Set(modelResults.map((r) => r.case))].map((name) => {
      const expected = fixtures.find((f) => f.name === name)!.expected;
      const caseScores = modelResults
        .filter((r) => r.case === name && r.parsed)
        .map((r) => score(r.parsed!, expected));
      const best = caseScores.length ? caseScores.reduce((a, b) => (b.percent > a.percent ? b : a)) : null;
      return { case: name, score: best };
    });
    return summarize(modelResults, perCase);
  });

  console.log(`\n${renderReport(summaries)}\n`);
  if (out) {
    const payload = {
      generatedAt: new Date().toISOString(),
      endpoint: endpointKey,
      runs,
      cases: fixtures.map((f) => f.name),
      models,
      summaries,
      results: results.map((r) => ({
        ...r,
        score: r.parsed ? score(r.parsed, fixtures.find((f) => f.name === r.case)!.expected) : null,
      })),
    };
    await writeFile(out, JSON.stringify(payload, null, 2));
    console.log(`Détail écrit dans ${out}`);
  }
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
