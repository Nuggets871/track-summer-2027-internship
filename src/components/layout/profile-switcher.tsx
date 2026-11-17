"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Check, ChevronsUpDown, Plus, Settings2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar } from "@/components/ui/avatar";
import { switchProfile } from "@/lib/actions/profiles";
import type { ProfileSummary } from "@/lib/data/profile";
import { cn } from "@/lib/utils";

type Props = {
  profiles: ProfileSummary[];
  activeProfileId: string;
  collapsed?: boolean;
  className?: string;
  /** Called after a successful switch, e.g. to close the mobile drawer. */
  onSwitch?: () => void;
  /** Called when a menu link is followed, e.g. to close the mobile drawer. */
  onNavigate?: () => void;
};

/**
 * Global workspace selector. Switching a profile changes what the whole app
 * reads: opportunities, leads, documents, search memory and the AI dossier.
 */
export function ProfileSwitcher({ profiles, activeProfileId, collapsed = false, className, onSwitch, onNavigate }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = profiles.find((profile) => profile.id === activeProfileId) ?? profiles[0];

  const select = (profileId: string) => {
    if (profileId === activeProfileId || pending) return;
    startTransition(async () => {
      await switchProfile(profileId);
      // A detail page from the previous workspace no longer resolves, so land
      // on Home rather than leaving the user on a 404.
      router.push("/");
      router.refresh();
      onSwitch?.();
    });
  };

  if (!active) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={pending}
          className={cn(
            "flex w-full items-center gap-2 rounded-md border border-sidebar-border bg-surface/60 px-2 py-1.5 text-left transition-colors hover:bg-sidebar-active/60 disabled:opacity-60",
            collapsed && "justify-center border-transparent bg-transparent px-0 hover:bg-sidebar-active/60",
            className,
          )}
          aria-label={`Profil actif : ${active.name}`}
        >
          <Avatar name={active.name} size={collapsed ? 26 : 24} />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-foreground">{active.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {active.headline || `${active.applicationCount} opportunité${active.applicationCount > 1 ? "s" : ""}`}
                </span>
              </span>
              <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align={collapsed ? "start" : "end"} className="w-64">
        <DropdownMenuLabel>Profils</DropdownMenuLabel>
        {profiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          return (
            <DropdownMenuItem
              key={profile.id}
              onSelect={() => select(profile.id)}
              className={cn("items-start gap-2.5 py-2", isActive && "bg-surface-muted/70")}
            >
              <Avatar name={profile.name} size={26} className="mt-0.5" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{profile.name}</span>
                  {isActive && <Check className="size-3.5 shrink-0 text-primary" />}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {profile.headline || `${profile.applicationCount} opportunité${profile.applicationCount > 1 ? "s" : ""}`}
                </span>
              </span>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profiles" onClick={onNavigate}>
            <Settings2 className="size-4" /> Gérer les profils
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profiles?new=1" onClick={onNavigate}>
            <Plus className="size-4" /> Nouveau profil
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
