import { ImageResponse } from "next/og";
import { iconColor } from "@/lib/theme-icon";

/**
 * Server side of the tab icon: the drawing.
 *
 * Kept apart from src/lib/theme-icon.ts, which the picker (a client
 * component) also imports: nothing here may reach the client bundle. Which
 * palette to draw comes from the account (see src/lib/data/theme.ts).
 */

/** The compass of lucide, inlined: a white link on transparent, so it can be
 * drawn over any palette. */
const COMPASS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`;

/**
 * A rounded square of the palette's primary, with the compass centred: the
 * same mark and framing as src/lib/brand/icon.svg (the fallback, in the app's
 * own rose), at any size. Shared by the tab icon and the iOS one so the two
 * never drift.
 */
export function paletteIcon(palette: string | null, px: number): ImageResponse {
  const mark = px * 0.69; // 10 of 64 a side, as in the static SVG
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: iconColor(palette),
          borderRadius: px * 0.24,
        }}
      >
        {/* Satori, the engine behind ImageResponse, only understands plain
            <img>: next/image does not exist in an image being generated. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          width={mark}
          height={mark}
          src={`data:image/svg+xml;base64,${Buffer.from(COMPASS_SVG).toString("base64")}`}
          alt=""
        />
      </div>
    ),
    { width: px, height: px },
  );
}
