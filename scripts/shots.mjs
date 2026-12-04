/**
 * Screenshots of the signed-in screens, for reviewing the interface.
 * Run with `node scripts/shots.mjs` while the dev server is up.
 */
import { chromium } from "playwright";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3301";
const email = process.env.DEMO_EMAIL || "demo@example.com";
const password = process.env.DEMO_PASSWORD || "demo1234";
const pages = (process.env.SHOT_PAGES || "/").split(",");

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1180, height: 860 }, deviceScaleFactor: 2 });
const page = await context.newPage();

await page.goto(`${BASE}/connexion`, { waitUntil: "networkidle" });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click('button[type="submit"]');
await page.waitForFunction(() => !location.pathname.startsWith("/connexion"), null, { timeout: 30000 });

for (const path of pages) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const name = path === "/" ? "home" : path.replace(/^\//, "").replace(/\//g, "-");
  await page.screenshot({ path: `/tmp/opencode/shot-${name}.png` });
  console.log(`/tmp/opencode/shot-${name}.png`);
}

await browser.close();
