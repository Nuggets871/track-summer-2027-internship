"use client";

import { Search } from "lucide-react";
import { useUIStore } from "@/store/ui-store";
import { Kbd } from "@/components/ui/kbd";

/**
 * Opens the command palette.
 *
 * Two shapes: a full field with the shortcut hints on a wide screen, and a
 * single square button on a phone, where the field plus the action buttons
 * did not fit on one row.
 */
export function SearchTrigger() {
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="hidden h-9 w-full max-w-sm items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm text-subtle-foreground transition-colors hover:border-border-strong hover:bg-surface-hover md:flex"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Rechercher...</span>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </button>

      <button
        onClick={() => setOpen(true)}
        aria-label="Rechercher"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground md:hidden"
      >
        <Search className="size-[18px]" />
      </button>
    </>
  );
}
