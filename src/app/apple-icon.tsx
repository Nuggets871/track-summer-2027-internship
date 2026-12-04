import { paletteIcon } from "@/lib/theme-icon.server";
import { getCurrentTheme } from "@/lib/data/theme";

/**
 * The icon iOS puts on the home screen, in the account's palette: the same
 * mark as the tab icon, at the 180px Apple asks for.
 */

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  return paletteIcon((await getCurrentTheme()).palette, 180);
}
