"use client";

import { useState } from "react";
import { FileText, Link2, Send } from "lucide-react";
import { useUIStore } from "@/store/ui-store";
import { cn } from "@/lib/utils";

const SECONDARY =
  "flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground";

/**
 * The daily gesture of the app, as a real field: paste the link of an offer
 * and press Enter, the analysis starts in the add dialog. The two other ways
 * in sit beside it. Typing lights the whole rounded field, not the bare input
 * inside it. When nothing is urgent the field is the next step, so its
 * button turns solid.
 */
export function PasteField({ prominent = false }: { prominent?: boolean }) {
  const openAddOpportunity = useUIStore((s) => s.openAddOpportunity);
  const [url, setUrl] = useState("");

  return (
    <form
      aria-label="Ajouter une offre"
      onSubmit={(event) => {
        event.preventDefault();
        openAddOpportunity("link", url.trim());
        setUrl("");
      }}
      className="relative z-[1] flex flex-wrap items-center gap-1 rounded-[20px] bg-surface p-2 shadow-[0_14px_40px_rgb(0_0_0/0.12)] transition-shadow duration-200 has-[input:focus]:shadow-[0_0_0_3px_var(--ring),0_14px_40px_rgb(0_0_0/0.12)] lg:min-h-[68px] lg:flex-nowrap lg:gap-3 lg:py-0 lg:pl-5 lg:pr-2.5"
    >
      <div className="order-1 flex min-w-0 flex-1 items-center gap-3 pl-3 lg:pl-0">
        <Link2 className="size-5 shrink-0 text-display-accent" aria-hidden />
        <input
          type="url"
          inputMode="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-label="Lien d'une offre"
          placeholder="Coller le lien d'une offre"
          className="paste-field-input h-12 min-w-0 flex-1 bg-transparent text-[16px] text-foreground placeholder:text-muted-foreground"
        />
      </div>
      <div className="order-3 flex basis-full flex-wrap items-center gap-x-1 lg:order-2 lg:basis-auto lg:flex-nowrap">
        <button type="button" onClick={() => openAddOpportunity("description")} aria-label="Coller une description" className={SECONDARY}>
          <FileText className="size-[15px]" /> <span className="sm:hidden">Une description</span><span className="hidden sm:inline">Coller une description</span>
        </button>
        <button type="button" onClick={() => openAddOpportunity("spontaneous")} aria-label="Candidature spontanée" className={SECONDARY}>
          <Send className="size-[15px]" /> <span className="sm:hidden">Spontanée</span><span className="hidden sm:inline">Candidature spontanée</span>
        </button>
      </div>
      <button
        type="submit"
        className={cn(
          "order-2 h-11 shrink-0 rounded-[14px] px-4 text-[14px] sm:px-5 font-semibold transition-colors lg:order-3",
          prominent
            ? "bg-primary text-primary-foreground hover:bg-primary-hover"
            : "bg-primary-soft text-primary-soft-foreground hover:bg-nav-active",
        )}
      >
        Ajouter
      </button>
    </form>
  );
}
