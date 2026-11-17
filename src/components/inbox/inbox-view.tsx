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
import { cn } from "@/lib/utils";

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
      toast.success("Piste convertie en opportunité");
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
    { key: "ALL" as const, label: "Toutes", count: advertisedLeads.length + spontaneousLeads.length },
    { key: "ADVERTISED" as const, label: "Offres", count: advertisedLeads.length },
    { key: "SPONTANEOUS" as const, label: "Spontanées", count: spontaneousLeads.length },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="inline-flex w-fit rounded-xl border border-border bg-surface-muted/50 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={kind === tab.key}
            onClick={() => setKind(tab.key)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
              kind === tab.key ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label} <span className="tabular-nums text-subtle-foreground">{tab.count}</span>
          </button>
        ))}
      </div>

      {leads.length === 0 ? (
        <p className="rounded-2xl bg-surface-muted/60 px-4 py-8 text-center text-[13px] text-muted-foreground">
          Rien en attente. Les pistes déposées par ChatGPT apparaissent ici.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {leads.map((lead) => {
            const spontaneous = lead.kind === "SPONTANEOUS";
            return (
              <li
                key={lead.id}
                className="flex items-start gap-3 rounded-2xl border border-border bg-surface px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">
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
                      <span className="inline-flex items-center gap-1">
                        <User className="size-3" /> {[lead.contactName, lead.contactValue].filter(Boolean).join(" · ")}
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
                    <p className="mt-1.5 line-clamp-2 text-[12px] text-muted-foreground">{lead.description || lead.note}</p>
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
