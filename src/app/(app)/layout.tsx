import type { Metadata } from "next";
import { connection } from "next/server";
import { Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { Providers } from "@/components/providers";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { CommandPalette } from "@/components/layout/command-palette";
import { QuickAddDialog } from "@/components/layout/quick-add-dialog";
import { getSearchIndex } from "@/lib/data/search-index";
import { requireUser } from "@/lib/auth/dal";
import { UserMenu } from "@/components/layout/user-menu";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Stage Copilot",
  description: "Analyse et suivi personnel de candidatures",
};

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Every screen reads from the runtime SQLite volume. Waiting for an actual
  // request prevents `next build` from freezing empty build-database results
  // into static pages that would hide persisted production data after deploy.
  await connection();
  // The app shell only exists for a signed-in user. The sign-in screens live
  // in their own route group (see src/app/(auth)) and never render this layout.
  const user = await requireUser();
  const searchIndex = await getSearchIndex();

  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      {/* suppressHydrationWarning: some browser extensions (e.g. ColorZilla's
          cz-shortcut-listen) inject attributes onto <body> before React
          hydrates · a real mismatch React would otherwise warn about, but
          one entirely outside the app's control. */}
      <body className="flex h-dvh min-h-full overflow-hidden bg-background text-foreground" suppressHydrationWarning>
        <Providers>
          <Sidebar userMenu={<UserMenu collapsed={false} />} isAdmin={user.isAdmin} />
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar userMenu={<UserMenu collapsed={false} />} isAdmin={user.isAdmin} />
            <main className="flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:px-8">{children}</div>
            </main>
          </div>
          <CommandPalette items={searchIndex} />
          <QuickAddDialog />
        </Providers>
      </body>
    </html>
  );
}
