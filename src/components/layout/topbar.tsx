import { getSmartAlerts } from "@/lib/data/notifications";
import { SearchTrigger } from "@/components/layout/search-trigger";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { QuickAddMenu } from "@/components/layout/quick-add-menu";
import { NotificationsBell } from "@/components/layout/notifications-bell";
import { MobileNav } from "@/components/layout/mobile-nav";

export async function Topbar({ userMenu, isAdmin = false }: { userMenu: React.ReactNode; isAdmin?: boolean }) {
  const alerts = await getSmartAlerts();

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur md:px-8">
      <MobileNav userMenu={userMenu} isAdmin={isAdmin} />
      <div className="max-w-md flex-1">
        <SearchTrigger />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <NotificationsBell alerts={alerts} />
        <ThemeToggle />
        <QuickAddMenu />
      </div>
    </header>
  );
}
