"use client";

import { useTransition } from "react";
import Link from "next/link";
import { LogOut, Palette, Settings2, ShieldCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ADMIN_NAV_ITEM, SETTINGS_NAV_ITEM } from "@/lib/nav";

/**
 * The avatar at the end of the top bar, and what used to sit at the foot of
 * the sidebar: the account, the settings, the look, the way out.
 */
export function AccountMenu({
  name,
  email,
  isAdmin = false,
  signOutAction,
}: {
  name: string;
  email: string;
  isAdmin?: boolean;
  signOutAction: () => Promise<void>;
}) {
  const [signingOut, startSignOut] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Compte, réglages et thème"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-[14px] font-bold text-primary-soft-foreground outline-none ring-ring transition-shadow focus-visible:ring-2"
      >
        {name.slice(0, 1).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-foreground">
            {name}
            {isAdmin && <ShieldCheck className="size-3.5 text-primary" role="img" aria-label="Administrateur" />}
          </span>
          <span className="truncate text-[12px] font-normal text-muted-foreground">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={SETTINGS_NAV_ITEM.href} aria-label="Réglages du compte">
            <Settings2 className="size-4" /> {SETTINGS_NAV_ITEM.label}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=appearance">
            <Palette className="size-4" /> Thème et ambiance
          </Link>
        </DropdownMenuItem>
        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link href={ADMIN_NAV_ITEM.href}>
              <ADMIN_NAV_ITEM.icon className="size-4" /> {ADMIN_NAV_ITEM.label}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {/* Not a form: choosing an item closes the menu at once, which removes
            the form from the page before the browser submits it, and the
            click did nothing. */}
        <DropdownMenuItem
          disabled={signingOut}
          onSelect={() => startSignOut(() => signOutAction())}
          className="text-danger-foreground"
        >
          <LogOut className="size-4" /> Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
