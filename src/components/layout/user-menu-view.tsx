"use client";

import { LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Who is signed in, and the way out. Purely presentational: the server
 * component next to it reads the session and passes the name down (a client
 * component cannot import the session layer).
 */
export function UserMenuView({
  name,
  collapsed,
  signOutAction,
}: {
  name: string;
  collapsed: boolean;
  signOutAction: () => Promise<void>;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg border border-sidebar-border px-2 py-1.5",
        collapsed && "justify-center px-0",
      )}
    >
      <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary-soft-foreground">
        {name.slice(0, 1).toUpperCase()}
      </div>
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{name}</span>
          <Link href="/profile" aria-label="Mon profil" className="text-subtle-foreground hover:text-foreground">
            <UserRound className="size-4" />
          </Link>
          <form action={signOutAction}>
            <button type="submit" aria-label="Se déconnecter" className="text-subtle-foreground hover:text-danger">
              <LogOut className="size-4" />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
