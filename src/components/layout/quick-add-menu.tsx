"use client";

import { usePathname } from "next/navigation";
import { FileText, Link2, MoreHorizontal, Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useUIStore } from "@/store/ui-store";

/**
 * The "add" action.
 *
 * Wide screens get the split button: the most used action on its own, the two
 * others one click away. On a phone the label and the split no longer fit the
 * top bar, so the whole thing folds into one icon that lists the three ways.
 */
export function QuickAddMenu() {
  const openAddOpportunity = useUIStore((s) => s.openAddOpportunity);

  return (
    <>
      <div className="hidden items-center md:flex">
        <Button size="sm" className="rounded-r-none" onClick={() => openAddOpportunity("link")}>
          <Plus /> Ajouter
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="default"
              className="rounded-l-none border-l border-primary-foreground/20 px-2"
              aria-label="Autres façons d'ajouter"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onSelect={() => openAddOpportunity("description")}>
              <FileText className="size-4" /> Coller une description
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openAddOpportunity("spontaneous")}>
              <Send className="size-4" /> Candidature spontanée
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="md:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" aria-label="Ajouter une candidature">
              <Plus /> Ajouter
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onSelect={() => openAddOpportunity("link")}>
              <Link2 className="size-4" /> Coller le lien d&apos;une offre
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openAddOpportunity("description")}>
              <FileText className="size-4" /> Coller une description
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openAddOpportunity("spontaneous")}>
              <Send className="size-4" /> Candidature spontanée
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}

/** The top bar's "Ajouter": everywhere but the home page, whose paste field
 * already is the way in. */
export function HeaderQuickAdd() {
  const pathname = usePathname();
  if (pathname === "/") return null;
  return (
    <div className="ml-1">
      <QuickAddMenu />
    </div>
  );
}
