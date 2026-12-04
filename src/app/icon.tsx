import { paletteIcon } from "@/lib/theme-icon.server";
import { getCurrentTheme } from "@/lib/data/theme";

/**
 * The tab icon, in the account's palette.
 *
 * Generated rather than frozen as a file, so changing the colour in
 * Paramètres also changes the tab, the bookmark and the home screen. It reads
 * the database, so it renders per request: the palette of whoever asks is what
 * it draws, and a signed-out visitor gets the app's own rose.
 */

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default async function Icon() {
  return paletteIcon((await getCurrentTheme()).palette, 32);
}
