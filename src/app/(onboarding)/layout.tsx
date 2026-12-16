import type { Metadata } from "next";
import { Caveat, Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { Providers } from "@/components/providers";
import { getCurrentTheme } from "@/lib/data/theme";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** The handwriting on the application folder and in Plume's speech bubbles. */
const caveat = Caveat({
  variable: "--font-hand",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "Bienvenue · Stage Copilot",
  description: "Ta première candidature prête en 10 minutes",
};

/**
 * Root layout for the first-run screens.
 *
 * No sidebar, no top bar: someone who just signed in does not know the app yet,
 * and a screen framed by a navigation they cannot use yet reads as noise. The
 * shell appears once they are actually inside.
 */
export default async function OnboardingRootLayout({ children }: { children: React.ReactNode }) {
  // Rendered with the page, never patched in: the palette is `data-theme` and
  // the mode the class next-themes would have set, so the first frame is
  // already dressed (see src/lib/data/theme.ts).
  const look = await getCurrentTheme();
  return (
    <html
      lang="fr"
      data-theme={look.palette}
      className={`${geistSans.variable} ${geistMono.variable} ${caveat.variable} h-full antialiased ${look.mode === "dark" ? "dark" : look.mode === "light" ? "light" : ""}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-background text-foreground" suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
