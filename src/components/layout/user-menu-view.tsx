"use client";

import Link from "next/link";
import { LogOut, Settings2, ShieldCheck } from "lucide-react";
import { Hint } from "@/components/ui/tooltip";

/**
 * Who is signed in, and the way out. Purely presentational: the server
 * component next to it reads the session and passes the name down (a client
 * component cannot import the session layer).
 */
export function UserMenuView({
  name,
  email,
  isAdmin = false,
  collapsed,
  signOutAction,
}: {
  name: string;
  email: string;
  isAdmin?: boolean;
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
      <Hint label={email}>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
          <span className="truncate">{name}</span>
          {isAdmin && (
            <Hint label="Administrateur">
              <span className="shrink-0 text-primary">
                <ShieldCheck className="size-3.5" role="img" aria-label="Administrateur" />
              </span>
            </Hint>
          )}
        </p>
        <p className="truncate text-[11px] leading-tight text-muted-foreground">{email}</p>
      </div>
      </Hint>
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
