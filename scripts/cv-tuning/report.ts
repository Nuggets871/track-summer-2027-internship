/**
 * Relit le JSON écrit par bench.ts et rend le tableau en Markdown, par CV.
 *
 *   npx tsx scripts/cv-tuning/report.ts chemin/vers/bench.json [--top 5]
 *
 * La qualité d'un modèle sur un CV est la moyenne de ses passes réussies.
 * Une passe en échec (tronquée, expirée, refusée) n'est pas un 0 % : elle est
 * comptée à part, car un échec est souvent un problème de réglage (plafond de
 * tokens, délai) et non une lecture fausse.
 */
import { readFile } from "node:fs/promises";

type Mark = { field: string; status: "OK" | "LENIENT" | "MANQUANT" | "FAUX" };
type Result = {
  case: string;
  model: string;
  run: number;
  ok: boolean;
  failure?: string;
  nmt: number;
  usage: { promptTokens: number | null; completionTokens: number | null; reasoningTokens: number | null };
  parsed: unknown;
  score: { percent: number; marks: Mark[]; skills: { precision: number; recall: number } } | null;
};
type Payload = { cases: string[]; models: string[]; results: Result[] };

const num = (v: number | null | undefined, d = 0) => (v == null ? "-" : v.toFixed(d));

function pct(values: number[], d = 1) {
  if (!values.length) return "-";
  return `${(values.reduce((a, b) => a + b, 0) / values.length * 100).toFixed(d)} %`;
}

/** The fields a recruiter notices when they are wrong, counted across runs. */
function keyErrors(runs: Result[]) {
  const wrong = new Map<string, number>();
  for (const run of runs) {
    for (const mark of run.score?.marks ?? []) {
      if (mark.status !== "FAUX") continue;
      const bucket = mark.field.startsWith("skills")
        ? "compétences"
        : mark.field.startsWith("experiences")
          ? "expériences"
          : mark.field.startsWith("educationHistory")
            ? "formations"
            : mark.field.startsWith("projects")
              ? "projets"
              : mark.field.startsWith("languages")
                ? "langues"
                : /Date$|yearsOfExperience|graduationYear/.test(mark.field)
                  ? "dates"
                  : mark.field;
      wrong.set(bucket, (wrong.get(bucket) ?? 0) + 1);
    }
  }
  return [...wrong.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ${n}`).join(", ") || "aucune";
}

async function main() {
  const file = process.argv[2];
  const topArg = process.argv.indexOf("--top");
  const top = topArg >= 0 ? Number(process.argv[topArg + 1]) : 3;
  if (!file) {
    console.error("Usage : npx tsx scripts/cv-tuning/report.ts bench.json [--top 3]");
    process.exitCode = 2;
    return;
  }
  const data = JSON.parse(await readFile(file, "utf8")) as Payload;
  const models = data.models.filter((m) => data.results.some((r) => r.model === m && r.ok));

  console.log("### Par CV, les meilleurs (qualité moyenne des passes réussies, vitesse, tokens de sortie)\n");
  console.log("| CV | Modèle | Qualité | Écarts principaux | Temps (s) | Sortie tok |");
  console.log("| --- | --- | --- | --- | --- | --- |");
  for (const name of data.cases) {
    const rows = models.map((model) => {
      const runs = data.results.filter((r) => r.case === name && r.model === model);
      const scored = runs.filter((r) => r.score);
      const quality = scored.reduce((a, r) => a + (r.score?.percent ?? 0), 0) / (scored.length || 1);
      return { model, runs, scored, quality };
    });
    rows.sort((a, b) => b.quality - a.quality);
    for (const row of rows.slice(0, top)) {
      const times = row.scored.map((r) => r.nmt / 1000);
      const out = row.scored.map((r) => r.usage.completionTokens ?? 0).filter((v) => v > 0);
      const fail = row.runs.length - row.scored.length;
      console.log(
        `| ${name} | ${row.model}${fail ? ` (${fail} échec${fail > 1 ? "s" : ""})` : ""} | ${pct(row.scored.map((r) => r.score!.percent))} | ${keyErrors(row.scored)} | ${times.length ? num(times.reduce((a, b) => a + b, 0) / times.length, 1) : "-"} | ${out.length ? num(out.reduce((a, b) => a + b, 0) / out.length) : "-"} |`,
      );
    }
  }

  console.log("\n### Profil de chaque modèle (toutes passes)\n");
  console.log("| Modèle | Qualité moyenne | CV lus | Échecs | Temps médian | Prompt tok | Raisonnement tok | Sortie tok |");
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const model of data.models) {
    const runs = data.results.filter((r) => r.model === model);
    const scored = runs.filter((r) => r.score);
    const times = runs.map((r) => r.nmt / 1000).sort((a, b) => a - b);
    const avg = (values: (number | null)[]) => {
      const kept = values.filter((v): v is number => v != null && v >= 0);
      return kept.length ? num(kept.reduce((a, b) => a + b, 0) / kept.length) : "-";
    };
    console.log(
      `| ${model} | ${pct(scored.map((r) => r.score!.percent))} | ${scored.length}/${runs.length} | ${runs.length - scored.length} | ${times.length ? num(times[Math.floor(times.length / 2)], 1) : "-"} | ${avg(scored.map((r) => r.usage.promptTokens))} | ${avg(scored.map((r) => r.usage.reasoningTokens))} | ${avg(scored.map((r) => r.usage.completionTokens))} |`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
