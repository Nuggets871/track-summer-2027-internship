/**
 * Downloads the three exports as a signed-in user and checks the files are
 * real (a PDF that opens, a workbook with the expected sheets).
 * Run with `node scripts/smoke-exports.mjs` while the dev server is up.
 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3301";
const email = process.env.DEMO_EMAIL || "demo@example.com";
const password = process.env.DEMO_PASSWORD || "demo1234";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();

await page.goto(`${BASE}/connexion`, { waitUntil: "networkidle" });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click('button[type="submit"]');
await page.waitForFunction(() => !location.pathname.startsWith("/connexion"), null, { timeout: 30000 });

async function download(path, label) {
  const [item] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.evaluate((p) => window.location.assign(p), path)]);
  const file = `/tmp/opencode/${label}`;
  await item.saveAs(file);
  return { file, name: item.suggestedFilename(), bytes: readFileSync(file) };
}

const summary = await download("/api/exports/pdf?kind=recapitulatif", "export-summary.pdf");
check("PDF récapitulatif téléchargé", summary.bytes.subarray(0, 4).toString() === "%PDF", `${summary.name}, ${summary.bytes.length} octets`);

const week = await download("/api/exports/pdf?kind=planning", "export-week.pdf");
check("PDF planning téléchargé", week.bytes.subarray(0, 4).toString() === "%PDF", `${week.name}, ${week.bytes.length} octets`);

const excel = await download("/api/exports/excel", "export.xlsx");
const isZip = excel.bytes.subarray(0, 2).toString() === "PK";
check("Excel téléchargé", isZip, `${excel.name}, ${excel.bytes.length} octets`);

// The workbook must contain the two sheets by name: read it back with the
// same library rather than grepping the compressed bytes.
const ExcelJS = (await import("exceljs")).default;
const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(excel.file);
const sheetNames = workbook.worksheets.map((sheet) => sheet.name);
const rows = workbook.getWorksheet("Candidatures")?.rowCount ?? 0;
check("classeur avec les deux feuilles", sheetNames.includes("Candidatures") && sheetNames.includes("Par mois"), sheetNames.join(", "));
check("le journal contient les candidatures", rows > 1, `${rows - 1} lignes`);

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications passées`);
process.exit(failed.length === 0 ? 0 : 1);
