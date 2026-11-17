"use client";

import { Link2, FileText, Send } from "lucide-react";
import { useUIStore } from "@/store/ui-store";

/**
 * The one action the app is built around. It is a real input, not a button
 * hidden behind a menu: pasting an offer is the daily gesture, so it sits in
 * the middle of the screen with the three ways in stated plainly.
 */
export function QuickAddButton() {
  const openAddOpportunity = useUIStore((s) => s.openAddOpportunity);

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <button
        type="button"
        onClick={() => openAddOpportunity("link")}
        className="btn-press flex w-full items-center gap-3 rounded-xl bg-primary px-4 py-3.5 text-left text-primary-foreground hover:bg-primary-hover"
      >
        <Link2 className="size-5 shrink-0" />
        <span className="text-[15px] font-semibold">Coller le lien d&apos;une offre</span>
      </button>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => openAddOpportunity("description")}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-medium text-muted-foreground hover:bg-surface-hover hover:text-foreground"
        >
          <FileText className="size-3.5" /> Coller une description
        </button>
        <button
          type="button"
          onClick={() => openAddOpportunity("spontaneous")}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-medium text-muted-foreground hover:bg-surface-hover hover:text-foreground"
        >
          <Send className="size-3.5" /> Candidature spontanée
        </button>
      </div>
    </section>
  );
}
