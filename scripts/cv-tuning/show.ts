import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCvWithRules } from "../../src/lib/cv-local-parser";

// CV_FIXTURES points at another folder of cases, such as fixtures-private/.
const root = process.env.CV_FIXTURES ? resolve(process.env.CV_FIXTURES) : fileURLToPath(new URL("./fixtures/", import.meta.url));

/** Prints the parse of each fixture, for reading beside expected.json. */
async function main() {
  const names = process.argv.length > 2 ? process.argv.slice(2) : await readdir(root);
  for (const name of names) {
    if (name.includes(".")) continue;
    const text = await readFile(join(root, name, "cv.txt"), "utf8");
    console.log(`\n===== ${name}`);
    console.log(JSON.stringify(parseCvWithRules(text), null, 1));
  }
}
main();
