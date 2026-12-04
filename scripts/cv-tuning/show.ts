import { readdir, readFile } from "node:fs/promises";
import { parseCvWithRules } from "../../src/lib/cv-local-parser";

/** Prints the parse of each fixture, for reading beside expected.json. */
async function main() {
  const names = process.argv.length > 2 ? process.argv.slice(2) : await readdir(new URL("./fixtures/", import.meta.url));
  for (const name of names) {
    if (name.includes(".")) continue;
    const text = await readFile(new URL(`./fixtures/${name}/cv.txt`, import.meta.url), "utf8");
    console.log(`\n===== ${name}`);
    console.log(JSON.stringify(parseCvWithRules(text), null, 1));
  }
}
main();
