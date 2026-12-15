import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Caveat, Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { Providers } from "@/components/providers";
import { getCurrentTheme } from "@/lib/data/theme";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { CommandPalette } from "@/components/layout/command-palette";
import { QuickAddDialog } from "@/components/layout/quick-add-dialog";
import { getSearchIndex } from "@/lib/data/search-index";
import { getNavBadges } from "@/lib/data/nav";
import { requireUser } from "@/lib/auth/dal";
import { UserMenu } from "@/components/layout/user-menu";
import { getSettings } from "@/lib/data/settings";
import { resolvePalette } from "@/lib/theme";
import { iconColor } from "@/lib/theme-icon";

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

  return (
    // The look of the account is rendered with the page: the palette as
    // `data-theme`, and the mode as the class next-themes would have put
    // there, so the first frame is already dressed and nothing has to be
    // patched before or after paint. suppressHydrationWarning is what lets
    // next-themes own the class from here on without a mismatch warning.
    <html
      lang="fr"
      data-theme={look.palette}
      className={`${geistSans.variable} ${geistMono.variable} ${caveat.variable} h-full antialiased ${look.mode === "dark" ? "dark" : look.mode === "light" ? "light" : ""}`}
      suppressHydrationWarning
    >
      {/* suppressHydrationWarning: some browser extensions (e.g. ColorZilla's
          cz-shortcut-listen) inject attributes onto <body> before React
          hydrates · a real mismatch React would otherwise warn about, but
          one entirely outside the app's control. */}
      <body className="flex h-dvh min-h-full overflow-hidden bg-background text-foreground" suppressHydrationWarning>
        <Providers>
          <Sidebar userMenu={<UserMenu collapsed={false} />} isAdmin={user.isAdmin} badges={badges} />
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar userMenu={<UserMenu collapsed={false} />} isAdmin={user.isAdmin} badges={badges} />
            <main className="flex-1 overflow-y-auto">
              {/* The page takes the whole column next to the sidebar: no
                  centred max width, so no empty margins on a wide screen.
                  Only a gutter keeps the content off the window edge. */}
              <div className="w-full px-5 py-8 md:px-8">{children}</div>
            </main>
          </div>
          <CommandPalette items={searchIndex} />
          <QuickAddDialog />
        </Providers>
      </body>
    </html>
  );
}
