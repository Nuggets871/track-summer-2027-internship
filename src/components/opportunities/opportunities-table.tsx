"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import type { PipelineStage } from "@prisma/client";
import { ArrowDown, ArrowUp, ArrowUpDown, CalendarRange, Search, X } from "lucide-react";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { OpportunityDocumentViewer } from "@/components/opportunities/opportunity-document-viewer";
import { updateApplicationStatus } from "@/lib/actions/applications";
import { filterApplications, sortApplications, type ApplicationSortKey } from "@/lib/filters";
import type { ApplicationWithRelations } from "@/lib/data/applications";
import { cn, formatDate } from "@/lib/utils";
import { matchLabel } from "@/lib/constants";

const QUICK_FILTERS = [
  { key: "all", label: "Toutes" },
  { key: "match80", label: "Match ≥ 80 %" },
  { key: "match70", label: "Match ≥ 70 %" },
  { key: "deadline", label: "Deadline < 14 j" },
  { key: "unscored", label: "Non analysées" },
] as const;

/** "01/10/26" from a native date input's "2026-10-01". */
function shortInputDate(value: string) {
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year.slice(2)}` : value;
}

type QuickFilterKey = (typeof QUICK_FILTERS)[number]["key"];

function matchColor(score: number | null | undefined) {
  if (score == null) return "text-muted-foreground";
  if (score >= 70) return "text-success-foreground";
  if (score >= 40) return "text-warning-foreground";
  return "text-danger-foreground";
}

/**
 * Compact dd/mm/yy date. The full "14 oct. 2026" wording is too wide to keep
 * the whole table visible on a laptop without horizontal scroll, so the tooltip
 * carries the long form.
 */
function shortDate(date: Date | string | null | undefined) {
  return formatDate(date, { day: "2-digit", month: "2-digit", year: "2-digit" });
}

/** Column widths that keep every column on screen from `xl` up. */
const COLUMN_WIDTHS = {
  company: "xl:w-[11%]",
  title: "xl:w-[12%]",
  location: "xl:w-[10%]",
  match: "xl:w-[7.5%]",
  status: "xl:w-[12.5%]",
  deadline: "xl:w-[8.5%]",
  nextAction: "xl:w-[11.5%]",
  documents: "xl:w-[8%]",
  createdAt: "xl:w-[9%]",
  updatedAt: "xl:w-[10%]",
} as const;

/** "City, Country" with the empty pieces dropped, so the cell never shows ", ." */
function locationLabel(application: ApplicationWithRelations) {
  return [application.city?.name, application.country?.name].filter(Boolean).join(", ");
}

export function OpportunitiesTable({
  opportunities,
  stages,
}: {
  opportunities: ApplicationWithRelations[];
  stages: PipelineStage[];
}) {
  const [search, setSearch] = useState("");
  const [statusId, setStatusId] = useState<string>("ALL");
  const [quickFilter, setQuickFilter] = useState<QuickFilterKey>("all");
  const [dateField, setDateField] = useState<"createdAt" | "updatedAt">("updatedAt");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<ApplicationSortKey>("updatedAt");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [, startTransition] = useTransition();

  const filtered = useMemo(() => {
    let rows = filterApplications(opportunities, {
      search,
      statusIds: statusId === "ALL" ? undefined : [statusId],
      minMatch: quickFilter === "match80" ? 80 : quickFilter === "match70" ? 70 : undefined,
      needsAnalysis: quickFilter === "unscored" ? true : undefined,
      deadlineWithinDays: quickFilter === "deadline" ? 14 : undefined,
      dateField,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
    rows = sortApplications(rows, sort, direction);
    return rows;
  }, [opportunities, search, statusId, quickFilter, dateField, dateFrom, dateTo, sort, direction]);

  const toggleSort = (key: ApplicationSortKey) => {
    if (key === sort) {
      setDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSort(key);
      setDirection(key === "company" || key === "deadline" ? "asc" : "desc");
    }
  };

  const renderSortIcon = (column: ApplicationSortKey) => {
    if (column !== sort) return <ArrowUpDown className="size-3" />;
    return direction === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />;
  };

  const hasPeriod = Boolean(dateFrom || dateTo);
  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (statusId !== "ALL" ? 1 : 0) +
    (quickFilter !== "all" ? 1 : 0) +
    (hasPeriod ? 1 : 0);
  const periodLabel = hasPeriod
    ? `${dateFrom ? shortInputDate(dateFrom) : "…"} → ${dateTo ? shortInputDate(dateTo) : "…"}`
    : "Période";

  const resetFilters = () => {
    setSearch("");
    setStatusId("ALL");
    setQuickFilter("all");
    setDateFrom("");
    setDateTo("");
    setDateField("updatedAt");
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full min-w-[200px] sm:w-auto sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Entreprise ou poste…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
              aria-label="Rechercher une opportunité"
            />
          </div>

          <Select value={statusId} onValueChange={setStatusId}>
            <SelectTrigger className="w-auto flex-1 sm:w-44 sm:flex-none" aria-label="Statut">
              <SelectValue placeholder="Tous les statuts" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tous les statuts</SelectItem>
              {stages.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="ml-auto flex items-center gap-1.5">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn("justify-start gap-2 font-normal", hasPeriod && "border-primary/40 bg-primary-soft/40")}
                  aria-label="Filtrer par période"
                >
                  <CalendarRange className="size-4 text-muted-foreground" />
                  <span className={cn(!hasPeriod && "text-muted-foreground")}>{periodLabel}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 p-3">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground">Période</p>
                    {hasPeriod && (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setDateFrom("");
                          setDateTo("");
                        }}
                      >
                        Effacer
                      </button>
                    )}
                  </div>

                  <div>
                    <p className="mb-1.5 text-xs text-muted-foreground">Filtrer par</p>
                    <div className="grid grid-cols-2 gap-0.5 rounded-md border border-border bg-surface-muted/50 p-0.5">
                      {[
                        { value: "updatedAt", label: "Modifiée" },
                        { value: "createdAt", label: "Ajoutée" },
                      ].map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={dateField === option.value}
                          onClick={() => setDateField(option.value as "createdAt" | "updatedAt")}
                          className={cn(
                            "h-7 rounded text-xs font-medium transition-colors",
                            dateField === option.value
                              ? "bg-surface text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">Du</span>
                      <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">Au</span>
                      <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                    </label>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="text-muted-foreground">
                <X /> Réinitialiser
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex max-w-full flex-wrap rounded-md border border-border bg-surface-muted/50 p-0.5">
            {QUICK_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={quickFilter === f.key}
                onClick={() => setQuickFilter(f.key)}
                className={cn(
                  "h-7 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors",
                  quickFilter === f.key
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          {activeFilterCount > 0 && (
            <span className="ml-auto text-xs text-muted-foreground">
              {filtered.length} sur {opportunities.length}
            </span>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Aucune opportunité" description="Ajuste tes filtres ou ajoute une offre avec le bouton Ajouter." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table className="xl:table-fixed xl:[&_td]:px-2 xl:[&_th]:px-2">
            <TableHeader>
              <TableRow>
                <TableHead onClick={() => toggleSort("company")} className={cn("cursor-pointer select-none", COLUMN_WIDTHS.company)}>
                  <span className="inline-flex items-center gap-1">Entreprise {renderSortIcon("company")}</span>
                </TableHead>
                <TableHead className={COLUMN_WIDTHS.title}>Poste</TableHead>
                <TableHead className={COLUMN_WIDTHS.location}>Localisation</TableHead>
                <TableHead onClick={() => toggleSort("match")} className={cn("cursor-pointer select-none", COLUMN_WIDTHS.match)}>
                  <span className="inline-flex items-center gap-1">Match {renderSortIcon("match")}</span>
                </TableHead>
                <TableHead className={COLUMN_WIDTHS.status}>Statut</TableHead>
                <TableHead onClick={() => toggleSort("deadline")} className={cn("cursor-pointer select-none", COLUMN_WIDTHS.deadline)}>
                  <span className="inline-flex items-center gap-1">Deadline {renderSortIcon("deadline")}</span>
                </TableHead>
                <TableHead className={COLUMN_WIDTHS.nextAction}>Prochaine action</TableHead>
                <TableHead className={COLUMN_WIDTHS.documents}>Documents</TableHead>
                <TableHead onClick={() => toggleSort("createdAt")} className={cn("cursor-pointer select-none", COLUMN_WIDTHS.createdAt)}>
                  <span className="inline-flex items-center gap-1">Ajoutée {renderSortIcon("createdAt")}</span>
                </TableHead>
                <TableHead onClick={() => toggleSort("updatedAt")} className={cn("cursor-pointer select-none", COLUMN_WIDTHS.updatedAt)}>
                  <span className="inline-flex items-center gap-1">Modifiée {renderSortIcon("updatedAt")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((o) => (
                <TableRow key={o.id} className="group">
                  <TableCell>
                    <Link
                      href={`/opportunities/${o.id}`}
                      title={o.company.name}
                      className="block truncate font-medium text-foreground hover:underline"
                    >
                      {o.company.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/opportunities/${o.id}`}
                      title={o.title}
                      className="block truncate text-muted-foreground group-hover:text-foreground"
                    >
                      {o.title}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <span className="block truncate" title={locationLabel(o) || undefined}>
                      {locationLabel(o) || "—"}
                    </span>
                  </TableCell>
                  <TableCell>
                    {o.jobAnalysis?.matchScore != null ? (
                      <span className={`font-semibold tabular-nums ${matchColor(o.jobAnalysis.matchScore)}`} title={matchLabel(o.jobAnalysis.matchScore)}>
                        {o.jobAnalysis.matchScore}%
                      </span>
                    ) : (
                      <span className="text-muted-foreground" title="Non analysée">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={o.statusId}
                      onValueChange={(next) => startTransition(() => updateApplicationStatus(o.id, next))}
                    >
                      <SelectTrigger className="h-7 w-36 text-xs xl:w-full xl:px-2" title={o.status.label}>
                        <SelectValue className="truncate" />
                      </SelectTrigger>
                      <SelectContent>
                        {stages.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            <Badge dotColor={s.color} variant="outline" className="border-0 p-0">
                              {s.label}
                            </Badge>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground" title={o.deadline ? formatDate(o.deadline) : undefined}>
                    {shortDate(o.deadline)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <span className="block max-w-[180px] truncate" title={o.nextAction || undefined}>
                      {o.nextAction || "—"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <OpportunityDocumentViewer
                      applicationId={o.id}
                      hasCv={o.generatedCv != null}
                      hasLetter={o.coverLetter != null}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground" title={formatDate(o.createdAt)}>
                    {shortDate(o.createdAt)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground" title={formatDate(o.updatedAt)}>
                    {shortDate(o.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
