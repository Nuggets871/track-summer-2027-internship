import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/data/settings";
import { iconColor } from "@/lib/theme-icon";

/**
 * What the "Add to home screen" sheet and an installed window read.
 *
 * Its icons are routes rather than files, so they follow the palette like the
 * tab icon (see src/app/icon.tsx). No "maskable" icon is declared: the
 * manifest asks for the plain square the route draws, and the launcher rounds
 * it to its own shape.
 */
export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { iconPalette } = await getSettings();
  const color = iconColor(iconPalette);

  return {
    name: "Stage Copilot",
    short_name: "Stage Copilot",
    description: "Analyse et suivi personnel de candidatures",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: color,
    icons: [
      { src: "/icon192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
