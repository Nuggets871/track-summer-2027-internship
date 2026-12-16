"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, type NavBadges } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * The main navigation, centred in the top bar: one pill per section.
 *
 * From a laptop width on; a narrower window opens the same entries in the
 * drawer (MobileNav), since six labelled pills no longer fit beside the
 * search and the account.
 */
export function NavTabs({ badges = {} }: { badges?: NavBadges }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href));

  return (
    <nav aria-label="Navigation principale" className="hidden lg:block">
      <ul className="flex items-center gap-0.5">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href);
          const badge = badges[item.href] ?? 0;
          return (
            <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[14px] font-medium transition-colors xl:px-3",
                    active ? "bg-nav-active text-nav-active-foreground" : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                  )}
                >
                  <item.icon className="hidden size-4 shrink-0 xl:block" />
                  <span>{item.label}</span>
                  {badge > 0 && (
                    <span aria-label={`${badge} à trier`} className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-badge px-1.5 text-[12px] font-bold tabular-nums text-badge-foreground">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  )}
                </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
