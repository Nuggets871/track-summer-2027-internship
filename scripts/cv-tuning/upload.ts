import { readFile } from "node:fs/promises";
import { extractTextFromCvFile } from "@/lib/cv-file-text";
import { parseCvWithRules } from "@/lib/cv-local-parser";

/**
 * The whole upload path for one fixture: the PDF is read the way the profile
 * page reads it, then parsed, so the text extractor and the rules are checked
 * together rather than on a text file written by hand.
 */
async function main() {
  const name = process.argv[2];
  if (!name) throw new Error("Usage: npx tsx scripts/cv-tuning/upload.ts <cas>");
  const file = new URL(`./fixtures/${name}/cv.pdf`, import.meta.url);
  const buffer = await readFile(file);
  const text = await extractTextFromCvFile(buffer, "cv.pdf", "application/pdf");
  console.log(JSON.stringify(parseCvWithRules(text), null, 1));
}

main();
