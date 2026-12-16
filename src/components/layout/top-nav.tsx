import Link from "next/link";
import { Compass } from "lucide-react";
import { getSmartAlerts } from "@/lib/data/notifications";
import { getSessionUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";
import { profileDisplayName } from "@/lib/data/profile";
import { NavTabs } from "@/components/layout/nav-tabs";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SearchButton } from "@/components/layout/search-trigger";
import { NotificationsBell } from "@/components/layout/notifications-bell";
import { AccountMenu } from "@/components/layout/account-menu";
import { HeaderQuickAdd } from "@/components/layout/quick-add-menu";
import type { NavBadges } from "@/lib/nav";

/**
 * The one bar of the app, across the top: the name on the left, the sections
 * in the middle, then search, notifications and the account. It replaced the
 * sidebar, whose six entries fit on one line. "Ajouter" sits here on every
 * page but the home, where the page itself is the field to paste into.
 */
export async function TopNav({ userMenu, isAdmin = false, badges = {} }: { userMenu: React.ReactNode; isAdmin?: boolean; badges?: NavBadges }) {
  const [alerts, user] = await Promise.all([getSmartAlerts(), getSessionUser()]);

  return (
    <header className="app-gutter relative z-20 flex h-16 shrink-0 items-center gap-2">
      <div className="flex flex-1 items-center gap-1">
        <MobileNav userMenu={userMenu} isAdmin={isAdmin} badges={badges} />
        <Link href="/" className="flex items-center gap-2.5 rounded-full pr-2 text-[14px] font-bold tracking-tight">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <Compass className="size-[18px]" />
          </span>
          <span className="hidden whitespace-nowrap sm:inline lg:hidden xl:inline">Stage Copilot</span>
        </Link>
      </div>
      <NavTabs badges={badges} />
      <div className="flex flex-1 items-center justify-end gap-1">
        <SearchButton />
        <NotificationsBell alerts={alerts} />
        <HeaderQuickAdd />
        {user && (
          <AccountMenu name={profileDisplayName(user)} email={user.email} isAdmin={user.isAdmin} signOutAction={signOut} />
        )}
      </div>
    </header>
  );
}
