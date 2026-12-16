"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MapPin, User, ExternalLink } from "lucide-react";
import type { Lead } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { convertLead, discardLead, deleteLead } from "@/lib/actions/leads";
import { outreachChannelLabel } from "@/lib/constants";
import { LeadRowActions, SourceBadge } from "@/components/inbox/lead-row-actions";
import { SegmentedControl } from "@/components/ui/segmented-control";

/**
 * The inbox is a triage list, not a dashboard: one list, one filter, and the
 * decision to convert or drop on each row. Nothing else competes for
 * attention.
 */
export function InboxView({
  advertisedLeads,
  spontaneousLeads,
}: {
  advertisedLeads: Lead[];
  spontaneousLeads: Lead[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<"ALL" | "ADVERTISED" | "SPONTANEOUS">("ALL");

  const convert = (id: string) => {
    startTransition(async () => {
      const applicationId = await convertLead(id);
      toast.success("Piste convertie en candidature");
      router.push(`/opportunities/${applicationId}`);
    });
  };

  const discard = (id: string) => {
    startTransition(async () => {
      await discardLead(id);
      router.refresh();
    });
  };

  const remove = (id: string) => {
    startTransition(async () => {
      await deleteLead(id);
      router.refresh();
    });
  };

  const actions = { pending, onConvert: convert, onDiscard: discard, onDelete: remove };

  const leads: Lead[] = [
    ...(kind === "SPONTANEOUS" ? [] : advertisedLeads),
    ...(kind === "ADVERTISED" ? [] : spontaneousLeads),
  ];

  const tabs = [
    { value: "ALL" as const, label: "Toutes", count: advertisedLeads.length + spontaneousLeads.length },
    { value: "ADVERTISED" as const, label: "Offres", count: advertisedLeads.length },
    { value: "SPONTANEOUS" as const, label: "Spontanées", count: spontaneousLeads.length },
  ];

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl label="Type de piste" options={tabs} value={kind} onChange={setKind} />

      {leads.length === 0 ? (
        <p className="rounded-[20px] bg-surface-muted/50 px-4 py-10 text-center text-[14px] text-muted-foreground">
          Rien à trier. Les offres que ton agent trouve arrivent ici.
        </p>
      ) : (
        // One panel, one row per lead: the list reads as a pile to sort, not
        // as a wall of separate cards.
        <ul className="overflow-hidden rounded-[22px] border border-border/70 bg-surface shadow-[var(--panel-shadow)]">
          {leads.map((lead) => {
            const spontaneous = lead.kind === "SPONTANEOUS";
            return (
              <li
                key={lead.id}
                className="flex flex-col gap-3 border-t border-border px-5 py-4 first:border-t-0 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">
                    {spontaneous
                      ? lead.company || "Entreprise inconnue"
                      : [lead.company, lead.role].filter(Boolean).join(" · ") || lead.url}
                  </p>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
                    {(lead.city || lead.country) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" /> {[lead.city, lead.country].filter(Boolean).join(", ")}
                      </span>
                    )}
                    {spontaneous && lead.role && <span>Rôle visé : {lead.role}</span>}
                    {spontaneous && (lead.contactName || lead.contactValue) && (
                      <span className="inline-flex min-w-0 items-center gap-1 [overflow-wrap:anywhere]">
                        <User className="size-3 shrink-0" /> {[lead.contactName, lead.contactValue].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    {spontaneous && lead.channel && <Badge variant="outline">{outreachChannelLabel(lead.channel)}</Badge>}
                    <SourceBadge source={lead.source} />
                    {lead.url && (
                      <a
                        href={lead.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-[220px] items-center gap-1 truncate text-primary hover:underline"
                      >
                        <ExternalLink className="size-3 shrink-0" /> {lead.url}
                      </a>
                    )}
                  </div>

                  {(lead.description || lead.note) && (
                    <p className="mt-1.5 line-clamp-2 text-[13px] text-muted-foreground">{lead.description || lead.note}</p>
                  )}
                </div>
                <LeadRowActions id={lead.id} {...actions} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
