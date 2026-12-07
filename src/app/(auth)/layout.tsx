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

/** The handwriting of the application folder these screens show. */
const caveat = Caveat({
  variable: "--font-hand",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "Stage Copilot",
  description: "Suivi personnel de candidatures",
};

/**
 * Root layout for the signed-out screens (sign in, sign up, password reset).
 * It renders no app shell: there is no account yet to show a sidebar for.
 */
export default async function AuthRootLayout({ children }: { children: React.ReactNode }) {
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
      <body className="min-h-full bg-background text-foreground" suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
