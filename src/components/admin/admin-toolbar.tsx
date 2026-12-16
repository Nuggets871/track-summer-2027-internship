"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Search, ShieldCheck, ShieldAlert, Trash2, UserCheck, UserX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminFilterHref, EMPTY_ADMIN_FILTER, isAdminFiltered, type AdminFilter } from "@/lib/admin-filter";
import { exportAccountsCsv } from "@/lib/actions/admin-export";
import { cn } from "@/lib/utils";

/**
 * The line above the accounts table: search, the filters, and the CSV export.
 *
 * The filter lives in the URL (read back by the page), so the search box is a
 * form and nothing about the filtering runs twice. The state buttons form one
 * group: exactly one of them is on, and the chosen one turns itself off
 * rather than leaving "Tous" lit next to "Corbeille".
 */
export function AdminToolbar({ filter }: { filter: AdminFilter }) {
  const router = useRouter();
  const [query, setQuery] = useState(filter.query);
  const [pending, startTransition] = useTransition();

  // Any change of filter starts again at page 1: page 4 of the old list has
  // nothing to do with the new one.
  const go = (next: Partial<AdminFilter>) => router.push(adminFilterHref({ ...filter, ...next, page: 1 }));

  const exportCsv = () => {
    startTransition(async () => {
      try {
        const csv = await exportAccountsCsv();
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `comptes-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Export CSV téléchargé");
      } catch {
        toast.error("Export impossible.");
      }
    });
  };

  const tabs = [
    { label: "Tous", icon: undefined, on: filter.state === "all" && !filter.adminsOnly && !filter.inactiveOnly, next: { state: "all" as const, adminsOnly: false, inactiveOnly: false } },
    { label: "Admins", icon: ShieldCheck, on: filter.adminsOnly, next: { adminsOnly: !filter.adminsOnly } },
    { label: "Inactifs", icon: UserX, on: filter.inactiveOnly, next: { inactiveOnly: !filter.inactiveOnly } },
    { label: "Suspendus", icon: ShieldAlert, on: filter.state === "suspended", next: { state: filter.state === "suspended" ? ("all" as const) : ("suspended" as const) } },
    { label: "Corbeille", icon: Trash2, on: filter.state === "bin", next: { state: filter.state === "bin" ? ("all" as const) : ("bin" as const) } },
  ];

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      {/* Keyed by the filter the server returned: navigating with another
          filter remounts the field with the new term, instead of keeping a
          stale one through an effect. */}
      <form
        key={filter.query}
        className="relative min-w-0 flex-1 sm:min-w-[200px]"
        onSubmit={(event) => {
          event.preventDefault();
          go({ query: query.trim() });
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nom ou adresse…"
          aria-label="Rechercher un compte"
          type="search"
          className="h-9 pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              go({ query: "" });
            }}
            aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-subtle-foreground hover:bg-surface-hover hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-1">
        {tabs.map((tab) => (
          <Button
            key={tab.label}
            size="sm"
            variant={tab.on ? "secondary" : "ghost"}
            aria-pressed={tab.on}
            disabled={pending}
            onClick={() => go(tab.next)}
            className={cn(!tab.on && "text-muted-foreground", "gap-1.5")}
          >
            {tab.icon && <tab.icon className="size-3.5" />}
            {tab.label}
          </Button>
        ))}
      </div>

      <div className="flex items-center gap-1 sm:ml-auto">
        {isAdminFiltered(filter) && (
          <Button size="sm" variant="ghost" onClick={() => router.push(adminFilterHref(EMPTY_ADMIN_FILTER))} disabled={pending} className="text-muted-foreground">
            <UserCheck className="size-3.5" /> Réinitialiser
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={exportCsv} disabled={pending}>
          <Download className="size-3.5" /> CSV
        </Button>
      </div>
    </div>
  );
}
