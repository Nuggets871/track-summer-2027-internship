"use client";

import Link from "next/link";
import { LogOut, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Who is signed in, and the way out. Purely presentational: the server
 * component next to it reads the session and passes the name down (a client
 * component cannot import the session layer).
 */
export function UserMenuView({
  name,
  email,
  collapsed,
  signOutAction,
}: {
  name: string;
  email: string;
  collapsed: boolean;
  signOutAction: () => Promise<void>;
}) {
  if (collapsed) {
    return (
      <Link
        href="/profile"
        aria-label={name}
        className="mx-auto flex size-8 items-center justify-center rounded-full bg-primary-soft text-[12px] font-bold text-primary-soft-foreground"
      >
        {name.slice(0, 1).toUpperCase()}
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-surface-muted/70 p-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-bold text-primary-soft-foreground">
        {name.slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold leading-tight">{name}</p>
        <p className="truncate text-[11px] leading-tight text-muted-foreground">{email}</p>
      </div>
      <Link href="/settings" aria-label="Réglages du compte" className="text-subtle-foreground hover:text-foreground">
        <Settings2 className="size-4" />
      </Link>
      <form action={signOutAction}>
        <button type="submit" aria-label="Se déconnecter" className="text-subtle-foreground hover:text-danger">
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );
}
