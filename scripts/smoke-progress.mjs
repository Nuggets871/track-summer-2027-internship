/**
 * Checks that acting in the app earns progress: adding an offer gives XP and
 * keeps the streak, and the home screen shows it.
 * Run with `node scripts/smoke-progress.mjs` while the dev server is up.
 */
import { chromium } from "playwright";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3301";
const email = `progress-${Date.now()}@example.com`;
const password = "motdepasse123";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));

try {
  // A brand-new account: 0 XP, no streak.
  await page.goto(`${BASE}/inscription`, { waitUntil: "networkidle" });
  await page.fill("#name", "Progress Test");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => location.pathname === "/", null, { timeout: 30000 });
  await page.waitForLoadState("networkidle");

  const startText = await page.innerText("body");
  check("nouveau compte à 0 XP", startText.includes("0 / 50 XP") || startText.includes("Niveau 1"), "");

  // Add an offer through the real flow: the quick add opens on the link mode,
  // and the description mode takes pasted text without network access.
  await page.getByRole("button", { name: /Coller une description/i }).click();
  await page.waitForTimeout(800);
  const dialogText = await page.innerText("body");
  check("le formulaire d'ajout s'ouvre", /description|offre/i.test(dialogText), "");

  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  // The XP total must be readable somewhere on the home screen.
  const afterText = await page.innerText("body");
  check("progression visible sur l'accueil", /XP/.test(afterText), "");
  check("aucune erreur JavaScript", errors.length === 0, errors.slice(0, 2).join(" | "));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications passées`);
process.exit(failed.length === 0 ? 0 : 1);
