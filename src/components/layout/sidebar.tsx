"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Compass } from "lucide-react";
import { ADMIN_NAV_ITEM, NAV_ITEMS, SETTINGS_NAV_ITEM, type NavBadges } from "@/lib/nav";
import { useUIStore } from "@/store/ui-store";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** The signed-in menu is rendered on the server and passed in as a slot: a
 * client component cannot import the session layer itself. */
export function Sidebar({ userMenu, isAdmin = false, badges = {} }: { userMenu: React.ReactNode; isAdmin?: boolean; badges?: NavBadges }) {
  const pathname = usePathname();
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);

  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href));

  const item = (href: string, label: string, Icon: typeof Compass) => {
    const active = isActive(href);
    const badge = badges[href] ?? 0;
    const link = (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium transition-colors",
          active ? "bg-sidebar-active text-primary-soft-foreground" : "text-sidebar-foreground hover:bg-surface-hover",
          collapsed && "justify-center px-0",
        )}
      >
        <span className="relative shrink-0">
          <Icon className={cn("size-[19px]", active ? "text-primary" : "text-subtle-foreground group-hover:text-foreground")} />
          {collapsed && badge > 0 && <span className="absolute -right-1 -top-1 size-2 rounded-full bg-primary ring-2 ring-sidebar" />}
        </span>
        {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
        {!collapsed && badge > 0 && (
          <span className="rounded-full bg-primary px-1.5 py-px text-[11px] font-bold tabular-nums leading-4 text-primary-foreground">{badge > 99 ? "99+" : badge}</span>
        )}
      </Link>
    );

    return (
      <li key={href}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{badge > 0 ? `${label} · ${badge} à trier` : label}</TooltipContent>
          </Tooltip>
        ) : (
          link
        )}
      </li>
    );
  };

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        className={cn(
          "hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-150 md:flex",
          collapsed ? "w-[72px]" : "w-[252px]",
        )}
      >
        <div className={cn("flex h-16 items-center gap-2.5 px-4", collapsed && "justify-center px-0")}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Compass className="size-[18px]" />
          </span>
          {!collapsed && <span className="truncate text-[15px] font-bold tracking-tight">Stage Copilot</span>}
        </div>

        <nav className="flex-1 overflow-y-auto px-3">
          <ul className="flex flex-col gap-1">{NAV_ITEMS.map((entry) => item(entry.href, entry.label, entry.icon))}</ul>
        </nav>

        <div className="flex flex-col gap-1 border-t border-sidebar-border p-3 pb-2">
          {isAdmin && item(ADMIN_NAV_ITEM.href, ADMIN_NAV_ITEM.label, ADMIN_NAV_ITEM.icon)}
          {item(SETTINGS_NAV_ITEM.href, SETTINGS_NAV_ITEM.label, SETTINGS_NAV_ITEM.icon)}
          <div className={cn("mt-1", collapsed && "hidden")}>{userMenu}</div>
          <button
            type="button"
            onClick={toggleSidebar}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px] font-medium text-subtle-foreground transition-colors hover:bg-surface-hover hover:text-foreground",
              collapsed && "mt-1 justify-center px-0",
            )}
            aria-label={collapsed ? "Déplier le menu" : "Réduire le menu"}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && <span>Réduire</span>}
          </button>
        </div>
      </aside>
    </TooltipProvider>
  );
}
