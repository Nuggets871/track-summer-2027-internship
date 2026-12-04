import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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

export const metadata: Metadata = {
  title: "Bienvenue · Stage Copilot",
  description: "Connecter une clé IA et importer un CV",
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased ${look.mode === "dark" ? "dark" : look.mode === "light" ? "light" : ""}`}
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
