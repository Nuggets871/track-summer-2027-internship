/**
 * End-to-end smoke test of the signed-in journey, run against a live dev
 * server. Not part of `npm test` (it needs a server and a browser): run it
 * with `node scripts/smoke-auth.mjs` while `npm run dev` is up.
 */
import { chromium } from "playwright";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3301";
const email = `smoke-${Date.now()}@example.com`;
const password = "motdepasse123";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
}

/** Waits until the visible page contains this text. */
async function waitForText(page, text, timeout = 20000) {
  return page
    .waitForFunction((needle) => document.body.innerText.includes(needle), text, { timeout })
    .then(() => true)
    .catch(() => false);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));

try {
  // 1. A signed-out visitor is sent to the sign-in screen.
  await page.goto(BASE, { waitUntil: "networkidle" });
  check("visiteur non connecté redirigé vers /connexion", page.url().includes("/connexion"), page.url());

  // 2. Sign up.
  await page.goto(`${BASE}/inscription`, { waitUntil: "networkidle" });
  await page.fill("#name", "Smoke Test");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
  const signedUp = await waitForText(page, "Smoke Test", 30000);
  check("inscription connecte l'utilisateur", signedUp && !page.url().includes("/inscription"), page.url());

  // 3. The app shell renders the account's own name.
  check("l'espace de l'utilisateur s'affiche", signedUp, "");

  // 4. A signed-in visitor does not see the sign-in screen again.
  await page.goto(`${BASE}/connexion`, { waitUntil: "networkidle" });
  check("connecté, /connexion renvoie vers l'app", !page.url().includes("/connexion"), page.url());

  // 5. A wrong password is refused, with a message that does not reveal
  //    whether the address exists.
  await page.context().clearCookies();
  await page.goto(`${BASE}/connexion`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", "mauvais-mot-de-passe1");
  await page.click('button[type="submit"]');
  const refused = await waitForText(page, "incorrect");
  check("mauvais mot de passe refusé", refused && page.url().includes("/connexion"), page.url());

  // 6. The right password gets in.
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
  const signedIn = await waitForText(page, "Smoke Test", 30000);
  check("bon mot de passe accepté", signedIn, page.url());

  await page.screenshot({ path: "/tmp/opencode/smoke-home.png", fullPage: false });
  check("aucune erreur JavaScript", errors.length === 0, errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} vérifications passées`);
process.exit(failed.length === 0 ? 0 : 1);
