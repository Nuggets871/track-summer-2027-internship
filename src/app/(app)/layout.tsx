import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Caveat, Cormorant_Garamond, Barlow_Condensed, Fraunces, Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { Providers } from "@/components/providers";
import { getCurrentTheme } from "@/lib/data/theme";
import { TopNav } from "@/components/layout/top-nav";
import { ForestTrunks } from "@/components/layout/forest-trunks";
import { ForestFloor } from "@/components/home/forest-undergrowth";
import { CritterTouch } from "@/components/layout/critter-touch";
import { FairySparkles } from "@/components/layout/fairy-sparkles";
import { CommandPalette } from "@/components/layout/command-palette";
import { QuickAddDialog } from "@/components/layout/quick-add-dialog";
import { getSearchIndex } from "@/lib/data/search-index";
import { getNavBadges } from "@/lib/data/nav";
import { requireUser } from "@/lib/auth/dal";
import { UserMenu } from "@/components/layout/user-menu";
import { getSettings } from "@/lib/data/settings";
import { resolvePalette } from "@/lib/theme";
import { iconColor } from "@/lib/theme-icon";
import { getAmbiance , isForestAmbiance } from "@/lib/ambiance";
import { cn } from "@/lib/utils";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** The handwriting of the application folder on the home page card. */
const caveat = Caveat({
  variable: "--font-hand",
  subsets: ["latin"],
  weight: ["600", "700"],
});

/** The display faces of the forest ambiances, for the big number of the
 * home page: a soft serif at dusk, a high-contrast one in the morning and
 * under the moon. Not preloaded: the garden, the default, never uses them. */
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["500", "600"],
  preload: false,
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  preload: false,
});

/** The mountain's face: the narrow letters of a trail sign or an old
 * climbing poster. Not preloaded either. */
const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["500", "600"],
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  // The icon follows the saved palette. The icon routes render per request
  // (src/app/icon.tsx); naming their URL with the colour in the query is what
  // lets a browser swap the tab icon when it changes, rather than keep the one
  // it cached. The picker rewrites the same tag on the spot (see
  // src/components/layout/theme-picker.tsx).
  const { iconPalette } = await getSettings();
  const version = `${resolvePalette(iconPalette)}-${iconColor(iconPalette).slice(1)}`;
  return {
    title: "Stage Copilot",
    description: "Analyse et suivi personnel de candidatures",
    // What the "Add to home screen" sheet and an installed window read; its
    // icons are routes for the same reason as the tab icon.
    manifest: "/manifest.webmanifest",
    icons: {
      // One PNG, generated in the saved colour: the tab reads it at 16 or 32
      // device pixels from the same file. It is the only icon declared, so
      // nothing frozen can shadow it (the static icon.svg and favicon.ico
      // moved to src/lib/brand and are not linked).
      icon: [{ url: `/icon?v=${version}`, type: "image/png", sizes: "32x32" }],
      apple: [{ url: `/apple-icon?v=${version}`, type: "image/png", sizes: "180x180" }],
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  // The browser chrome (the bar above the page on a phone) takes the palette
  // too. From Next 14 on this belongs in `viewport`, not in `metadata`.
  const { iconPalette } = await getSettings();
  return { themeColor: iconColor(iconPalette) };
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Every screen reads from the runtime SQLite volume. Waiting for an actual
  // request prevents `next build` from freezing empty build-database results
  // into static pages that would hide persisted production data after deploy.
  await connection();
  // The app shell only exists for a signed-in user. The sign-in screens live
  // in their own route group (see src/app/(auth)) and never render this layout.
  const user = await requireUser();
  const [searchIndex, look, badges] = await Promise.all([getSearchIndex(), getCurrentTheme(), getNavBadges()]);

  const ambiance = getAmbiance(look.ambiance);
  // A forest ambiance brings its own light: it pins the mode, and next-themes
  // is told to keep it (see Providers). The garden follows the account's.
  const mode = ambiance.forcedMode ?? look.mode;

  return (
    // The look of the account is rendered with the page: the palette as
    // `data-theme`, the ambiance as `data-ambiance`, the fairy cursor as
    // `data-cursor`, and the mode as the
    // class next-themes would have put there, so the first frame is already
    // dressed and nothing has to be patched before or after paint.
    // suppressHydrationWarning is what lets next-themes own the class from
    // here on without a mismatch warning.
    <html
      lang="fr"
      data-theme={look.palette}
      data-ambiance={ambiance.id}
      data-cursor={look.fairyCursor ? "fee" : undefined}
      className={`${geistSans.variable} ${geistMono.variable} ${caveat.variable} ${fraunces.variable} ${cormorant.variable} ${barlowCondensed.variable} antialiased ${mode === "dark" ? "dark" : mode === "light" ? "light" : ""}`}
      suppressHydrationWarning
    >
      {/* suppressHydrationWarning: some browser extensions (e.g. ColorZilla's
          cz-shortcut-listen) inject attributes onto <body> before React
          hydrates · a real mismatch React would otherwise warn about, but
          one entirely outside the app's control. */}
      <body className="min-h-dvh bg-background text-foreground" suppressHydrationWarning>
        <Providers mode={look.mode} forcedMode={ambiance.forcedMode ?? undefined}>
          {isForestAmbiance(ambiance.id) && <ForestTrunks ambiance={ambiance.id} />}
          {isForestAmbiance(ambiance.id) && <ForestFloor ambiance={ambiance.id} />}
          {ambiance.liveScene && <CritterTouch />}
          <FairySparkles />
          <TopNav userMenu={<UserMenu collapsed={false} />} isAdmin={user.isAdmin} badges={badges} />
          {/* The page takes the whole width, with a gutter that widens in a
              forest ambiance to leave the sides to the trunks. On a phone
              its end keeps room for the forest floor, fixed at the bottom. */}
          <main className={cn("app-gutter relative pb-12 pt-4", isForestAmbiance(ambiance.id) && "max-md:pb-32")}>{children}</main>
          <CommandPalette items={searchIndex} />
          <QuickAddDialog />
        </Providers>
      </body>
    </html>
  );
}
