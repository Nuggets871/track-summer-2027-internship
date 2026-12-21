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
import { SegmentedControl } from "@/components/ui/segmented-control";
import { matchLabel } from "@/lib/constants";
import { Hint } from "@/components/ui/tooltip";

const QUICK_FILTERS = [
  { value: "all", label: "Toutes" },
  { value: "match80", label: "Match ≥ 80 %" },
  { value: "match70", label: "Match ≥ 70 %" },
  { value: "deadline", label: "Deadline < 14 j" },
  { value: "unscored", label: "Non analysées" },
] as const;

const DATE_FIELDS = [
  { value: "updatedAt", label: "Modifiée" },
  { value: "createdAt", label: "Ajoutée" },
] as const;

/** "01/10/26" from a native date input's "2026-10-01". */
function shortInputDate(value: string) {
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year.slice(2)}` : value;
}

type QuickFilterKey = (typeof QUICK_FILTERS)[number]["value"];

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

/** Column widths that keep every column on screen from `lg` up. The location
 * waits for an `xl` width; the documents column is as wide as its buttons. */
const COLUMN_WIDTHS = {
  company: "lg:w-[17%]",
  title: "lg:w-[21%]",
  location: "hidden xl:table-cell xl:w-[14%]",
  match: "lg:w-[8%]",
  status: "lg:w-[150px]",
  deadline: "lg:w-[10%]",
  nextAction: "lg:w-[16%]",
  documents: "lg:w-[88px]",
} as const;

/** How the list can be ordered on a phone, where there is no column header to click. */
const SORT_OPTIONS: { value: ApplicationSortKey; label: string }[] = [
  { value: "updatedAt", label: "Modifiées récemment" },
  { value: "deadline", label: "Deadline la plus proche" },
  { value: "match", label: "Meilleur match" },
  { value: "company", label: "Entreprise (A à Z)" },
];

/** "City, Country" with the empty pieces dropped, so the cell never shows ", ." */
function locationLabel(application: ApplicationWithRelations) {
  return [application.city?.name, application.country?.name].filter(Boolean).join(", ");
}

function StatusSelect({
  application,
  stages,
  onChange,
  className,
}: {
  application: ApplicationWithRelations;
  stages: PipelineStage[];
  onChange: (statusId: string) => void;
  className?: string;
}) {
  return (
    <Select value={application.statusId} onValueChange={onChange}>
      <SelectTrigger aria-label={`Statut de ${application.company.name}`} className={cn("h-7 min-w-0 px-2 text-xs", className)}>
        {/* The value shrinks with its column: the label ends in an ellipsis
            rather than pushing the chevron out of the field. */}
        <span className="flex min-w-0 flex-1 text-left">
          <SelectValue>
            <Badge dotColor={application.status.color} variant="outline" className="max-w-full border-0 p-0">
              <span className="truncate">{application.status.label}</span>
            </Badge>
          </SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent>
        {stages.map((stage) => (
          <SelectItem key={stage.id} value={stage.id}>
            <Badge dotColor={stage.color} variant="outline" className="border-0 p-0">
              {stage.label}
            </Badge>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MatchValue({ score }: { score: number | null | undefined }) {
  return score != null ? (
    <Hint label={matchLabel(score)}>
      <span className={`font-semibold tabular-nums ${matchColor(score)}`}>{score}%</span>
    </Hint>
  ) : (
    <Hint label="Non analysée">
      <span className="text-muted-foreground">·</span>
    </Hint>
  );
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

  const changeStatus = (applicationId: string, nextStatusId: string) =>
    startTransition(() => updateApplicationStatus(applicationId, nextStatusId));

  const chooseSort = (key: ApplicationSortKey) => {
    setSort(key);
    setDirection(key === "company" || key === "deadline" ? "asc" : "desc");
  };

  const resetFilters = () => {
    setSearch("");
    setStatusId("ALL");
    setQuickFilter("all");
    setDateFrom("");
    setDateTo("");
    setDateField("updatedAt");
  };

  return (
    <div className="flex flex-col gap-4">
      {/* The filters sit on the page itself, as pills: a frame around them
          would be a box above the box of the list. */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full min-w-[200px] sm:w-auto sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Entreprise ou poste…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-full pl-10"
              aria-label="Rechercher une candidature"
            />
          </div>

          <Select value={statusId} onValueChange={setStatusId}>
            <SelectTrigger className="w-auto flex-1 rounded-full sm:w-48 sm:flex-none" aria-label="Statut">
              <SelectValue placeholder="Tous les statuts">
                {stages.find((stage) => stage.id === statusId)?.label ?? "Tous les statuts"}
              </SelectValue>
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
                  shape="pill"
                  className={cn("justify-start gap-2 bg-surface font-normal", hasPeriod && "border-primary/40 bg-primary-soft/40")}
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
                    <SegmentedControl
                      label="Date filtrée"
                      fullWidth
                      options={DATE_FIELDS}
                      value={dateField}
                      onChange={setDateField}
                    />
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
          <SegmentedControl label="Filtre rapide" tone="primary" options={QUICK_FILTERS} value={quickFilter} onChange={setQuickFilter} />

          {activeFilterCount > 0 && (
            <span className="ml-auto text-xs text-muted-foreground">
              {filtered.length} sur {opportunities.length}
            </span>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Aucune candidature" description="Ajuste tes filtres ou ajoute une offre avec le bouton Ajouter." />
      ) : (
        <>
        {/* Below a laptop width each application is a card: the eight
            columns of the table do not fit, and a table wider than the
            screen would push the whole page sideways. */}
        <div className="flex flex-col gap-2.5 lg:hidden">
          <Select value={sort} onValueChange={(value) => chooseSort(value as ApplicationSortKey)}>
            <SelectTrigger aria-label="Trier" className="h-9 w-auto self-end gap-1.5 rounded-full text-xs">
              <ArrowUpDown className="size-3.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end" className="min-w-[210px]">
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {/* grid-cols-1, not the implicit column: an implicit track grows to
              the full width of a long company name, truncate or not, and the
              phone then zooms the whole page out to fit it. */}
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {filtered.map((o) => (
              <li key={o.id} className="flex min-w-0 flex-col gap-2.5 rounded-[20px] border border-border/70 bg-surface p-4 shadow-[var(--panel-shadow)]">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/opportunities/${o.id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-foreground">{o.company.name}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">{o.title}</span>
                  </Link>
                  <OpportunityDocumentViewer applicationId={o.id} hasCv={o.generatedCv != null} hasLetter={o.coverLetter != null} className="-mr-1 -mt-1 shrink-0" />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                  <StatusSelect application={o} stages={stages} onChange={(next) => changeStatus(o.id, next)} className="w-auto max-w-[180px] gap-1.5" />
                  {o.jobAnalysis?.matchScore != null && <span>Match <MatchValue score={o.jobAnalysis.matchScore} /></span>}
                  {o.deadline && <span className="whitespace-nowrap">Deadline {formatDate(o.deadline)}</span>}
                  {locationLabel(o) && <span className="min-w-0 truncate">{locationLabel(o)}</span>}
                </div>
                {o.nextAction && <p className="truncate border-t border-border pt-2 text-xs text-muted-foreground">À faire : <span className="text-foreground">{o.nextAction}</span></p>}
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden overflow-hidden rounded-[22px] border border-border/70 bg-surface shadow-[var(--panel-shadow)] lg:block">
          <Table className="lg:table-fixed lg:[&_td]:px-2 lg:[&_th]:px-2">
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((o) => (
                <TableRow key={o.id} className="group hover:bg-surface-hover/60">
                  <TableCell>
                    <Hint label={o.company.name}>
                      <Link href={`/opportunities/${o.id}`} className="block truncate font-semibold text-foreground hover:underline">
                        {o.company.name}
                      </Link>
                    </Hint>
                  </TableCell>
                  <TableCell>
                    <Hint label={o.title}>
                      <Link href={`/opportunities/${o.id}`} className="block truncate text-muted-foreground group-hover:text-foreground">
                        {o.title}
                      </Link>
                    </Hint>
                  </TableCell>
                  <TableCell className={cn("text-muted-foreground", COLUMN_WIDTHS.location)}>
                    <Hint label={locationLabel(o)}>
                      <span className="block truncate">{locationLabel(o) || "·"}</span>
                    </Hint>
                  </TableCell>
                  <TableCell>
                    <MatchValue score={o.jobAnalysis?.matchScore} />
                  </TableCell>
                  <TableCell>
                    <StatusSelect application={o} stages={stages} onChange={(next) => changeStatus(o.id, next)} className="w-full" />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <Hint label={o.deadline && formatDate(o.deadline)}>
                      <span>{shortDate(o.deadline)}</span>
                    </Hint>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <Hint label={o.nextAction}>
                      <span className="block truncate">{o.nextAction || "·"}</span>
                    </Hint>
                  </TableCell>
                  <TableCell>
                    <OpportunityDocumentViewer
                      applicationId={o.id}
                      hasCv={o.generatedCv != null}
                      hasLetter={o.coverLetter != null}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        </>
      )}
    </div>
  );
}
