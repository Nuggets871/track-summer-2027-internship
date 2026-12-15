"use client";

import { Link2, FileText, Send } from "lucide-react";
import { useUIStore } from "@/store/ui-store";

const SECONDARY =
  "flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground";

/**
 * The one action the app is built around: pasting an offer is the daily
 * gesture, so it opens the home page with the two other ways in beside it.
 */
export function QuickAddButton() {
  const openAddOpportunity = useUIStore((s) => s.openAddOpportunity);

  return (
    <section className="flex flex-col gap-1 rounded-2xl border border-border bg-surface p-2 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={() => openAddOpportunity("link")}
        className="btn-press flex flex-1 items-center gap-3 rounded-xl bg-primary px-4 py-3.5 text-left text-primary-foreground hover:bg-primary-hover"
      >
        <Link2 className="size-5 shrink-0" />
        <span className="text-[15px] font-semibold">Coller le lien d&apos;une offre</span>
      </button>
      <button type="button" onClick={() => openAddOpportunity("description")} className={SECONDARY}>
        <FileText className="size-4" /> Coller une description
      </button>
      <button type="button" onClick={() => openAddOpportunity("spontaneous")} className={SECONDARY}>
        <Send className="size-4" /> Candidature spontanée
      </button>
    </section>
  );
}
