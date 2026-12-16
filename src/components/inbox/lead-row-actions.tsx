"use client";

import { Trash2, X, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** The three decisions available on a lead, kept next to the list that uses them. */

export type LeadActions = {
  pending: boolean;
  onConvert: (id: string) => void;
  onDiscard: (id: string) => void;
  onDelete: (id: string) => void;
};

export function LeadRowActions({ id, pending, onConvert, onDiscard, onDelete }: LeadActions & { id: string }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button size="sm" variant="soft" shape="pill" onClick={() => onConvert(id)} disabled={pending}>
        Convertir <ArrowRight className="size-3.5" />
      </Button>
      <Button size="icon-sm" variant="ghost" onClick={() => onDiscard(id)} disabled={pending} aria-label="Écarter">
        <X className="size-4" />
      </Button>
      <Button size="icon-sm" variant="ghost" onClick={() => onDelete(id)} disabled={pending} aria-label="Supprimer">
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

export function SourceBadge({ source }: { source: string | null }) {
  if (!source) return null;
  return <Badge variant={source === "Manuel" ? "outline" : "primary"}>{source}</Badge>;
}
