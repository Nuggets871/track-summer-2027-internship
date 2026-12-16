"use client";

import { Search } from "lucide-react";
import { useUIStore } from "@/store/ui-store";
import { Hint } from "@/components/ui/tooltip";

/** The search of the top bar: an icon, the field opens with ⌘K anywhere. */
export function SearchButton() {
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);
  return (
    <Hint label="Rechercher (⌘K)" side="bottom">
      <button
        onClick={() => setOpen(true)}
        aria-label="Rechercher"
        className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
      >
        <Search className="size-[18px]" />
      </button>
    </Hint>
  );
}
