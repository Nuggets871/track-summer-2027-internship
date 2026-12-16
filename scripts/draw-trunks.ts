/**
 * Writes the still layer of the forest trunks to public/ambiance, from the
 * same drawing the page inlines its live layer from (src/lib/scenes/trunks.ts).
 * Run it after changing that drawing: tests/home-scenes.test.ts fails while a
 * file is out of date.
 *
 *   npx tsx scripts/draw-trunks.ts
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawTrunk, trunkFile, type TrunkSide } from "../src/lib/scenes/trunks";

const folder = join(process.cwd(), "public", "ambiance");
for (const ambiance of ["souche", "papillons", "cercle"] as const) {
  for (const side of ["left", "right"] as TrunkSide[]) {
    const { still } = drawTrunk(ambiance, side);
    writeFileSync(join(folder, trunkFile(ambiance, side)), still);
    console.log(trunkFile(ambiance, side), `${Math.round(still.length / 1024)} Ko`);
  }
}
