import { getSmartAlerts } from "@/lib/data/notifications";
import { SearchTrigger } from "@/components/layout/search-trigger";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { QuickAddMenu } from "@/components/layout/quick-add-menu";
import { NotificationsBell } from "@/components/layout/notifications-bell";
import { MobileNav } from "@/components/layout/mobile-nav";
import type { NavBadges } from "@/lib/nav";

export async function Topbar({ userMenu, isAdmin = false, badges = {} }: { userMenu: React.ReactNode; isAdmin?: boolean; badges?: NavBadges }) {
  const alerts = await getSmartAlerts();

  return (
    <header className="shrink-0 border-b border-border bg-background/80 backdrop-blur">
      {/* Same edges as the page below (see the layout's full-width column), so
          the search starts where the content does and the actions end above
          its right edge. */}
      <div className="flex h-16 w-full items-center gap-2 px-3 md:gap-3 md:px-8">
        <MobileNav userMenu={userMenu} isAdmin={isAdmin} badges={badges} />
        {/* The field keeps a readable width; the space it does not take is
            free, which is what carries the actions to the column's right
            edge instead of leaving the row bunched on the left. */}
        <div className="flex min-w-0 flex-1 items-center md:max-w-md">
          <SearchTrigger />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-1">
          <NotificationsBell alerts={alerts} />
          <ThemeToggle />
          <QuickAddMenu />
        </div>
      </div>
    </header>
  );
}
