"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity as ActivityIcon,
  CalendarCheck2,
  CalendarDays,
  Flame,
  Trophy,
} from "lucide-react";
import {
  addDays,
  eachDayOfInterval,
  eachWeekOfInterval,
  endOfWeek,
  format,
  startOfDay,
  startOfWeek,
  subDays,
  subWeeks,
} from "date-fns";
import { fr } from "date-fns/locale";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActivityFeedEntry, ActivityType } from "@/lib/data/activity";
import { cn } from "@/lib/utils";

const WEEKDAY_LABELS = ["lun.", "", "mer.", "", "ven.", "", ""];

/** Five steps, from "nothing" to "a lot", like GitHub's contribution graph. */
const LEVELS = [
  "bg-surface-muted",
  "bg-primary/25",
  "bg-primary/45",
  "bg-primary/70",
  "bg-primary",
] as const;

function levelFor(count: number) {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

const TYPE_META: Record<ActivityType, { label: string; dot: string }> = {
  CREATED: { label: "Ajout", dot: "bg-primary" },
  STATUS_CHANGE: { label: "Statut", dot: "bg-primary/60" },
  APPLIED: { label: "Envoi", dot: "bg-success" },
  FOLLOW_UP: { label: "Relance", dot: "bg-warning" },
  NOTE: { label: "Note", dot: "bg-muted-foreground" },
  DOCUMENT: { label: "Document", dot: "bg-primary/60" },
  INTERVIEW_PREP: { label: "Entretien", dot: "bg-warning" },
  COVER_LETTER: { label: "Lettre", dot: "bg-primary" },
  CV: { label: "CV", dot: "bg-primary" },
};

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

/**
 * GitHub-style contribution graph of everything the user did in the tracker:
 * status changes, notes, documents, letters, CVs, applications sent… The
 * activity feed is grouped by the viewer's local day, not the server's.
 */
export function ActivityHeatmap({
  entries,
  progress,
}: {
  entries: ActivityFeedEntry[];
  /** The real streak and totals, from the progress system. The calendar must
   * agree with the home screen, so those numbers are passed in rather than
   * recomputed from the activity log. */
  progress: { current: number; longest: number; activeDays: number };
}) {
  const calendar = useMemo(() => {
    const today = startOfDay(new Date());
    const end = endOfWeek(today, { weekStartsOn: 1 });
    const start = subWeeks(startOfWeek(end, { weekStartsOn: 1 }), 52);
    const weeks = eachWeekOfInterval({ start, end }, { weekStartsOn: 1 }).map((weekStart) =>
      eachDayOfInterval({ start: weekStart, end: addDays(weekStart, 6) }),
    );
    return { today, start, weeks };
  }, []);

  const byDay = useMemo(() => {
    const map = new Map<string, ActivityFeedEntry[]>();
    for (const entry of entries) {
      const key = dayKey(new Date(entry.createdAt));
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return map;
  }, [entries]);

  const stats = useMemo(() => {
    let total = 0;
    let activeDays = 0;
    let best = 0;
    let run = 0;

    for (
      let day = calendar.start;
      day.getTime() <= calendar.today.getTime();
      day = addDays(day, 1)
    ) {
      const count = byDay.get(dayKey(day))?.length ?? 0;
      total += count;
      if (count > 0) {
        activeDays += 1;
        run += 1;
        best = Math.max(best, run);
      } else {
        run = 0;
      }
    }

    // A streak stays alive until the end of today, so it also counts when the
    // last active day was yesterday.
    let streak = 0;
    let cursor = calendar.today;
    if (!byDay.has(dayKey(cursor))) cursor = subDays(cursor, 1);
    while (byDay.has(dayKey(cursor))) {
      streak += 1;
      cursor = subDays(cursor, 1);
    }

    return { total, activeDays, best, streak };
  }, [byDay, calendar]);

  const mostRecentActive = useMemo(() => {
    for (
      let day = calendar.today;
      day.getTime() >= calendar.start.getTime();
      day = subDays(day, 1)
    ) {
      if (byDay.has(dayKey(day))) return day;
    }
    return calendar.today;
  }, [byDay, calendar]);

  const [selected, setSelected] = useState<Date>(mostRecentActive);
  const selectedEntries = byDay.get(dayKey(selected)) ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={ActivityIcon} label="Activités" value={stats.total} />
        <StatTile icon={CalendarCheck2} label="Jours actifs" value={progress.activeDays} />
        <StatTile icon={Flame} label="Série actuelle" value={`${progress.current} j`} />
        <StatTile icon={Trophy} label="Meilleure série" value={`${progress.longest} j`} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ActivityIcon className="size-4 text-primary" /> Activité
          </CardTitle>
          <CardDescription>
            {format(calendar.start, "d MMM yyyy", { locale: fr })} · {format(calendar.today, "d MMM yyyy", { locale: fr })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto pb-1">
            <div className="mx-auto flex w-max flex-col gap-1">
              <div className="flex h-4 gap-[3px] pl-10">
                {calendar.weeks.map((week, index) => {
                  const firstOfMonth = week.find((day) => day.getDate() === 1);
                  return (
                    <div key={index} className="relative w-[17px]">
                      {firstOfMonth && firstOfMonth.getTime() <= calendar.today.getTime() && (
                        <span className="absolute left-0 top-0 whitespace-nowrap text-[11px] text-muted-foreground">
                          {format(firstOfMonth, "MMM", { locale: fr })}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <div className="flex flex-col gap-[3px]">
                  {WEEKDAY_LABELS.map((label, index) => (
                    <div
                      key={index}
                      className="h-[17px] w-8 text-right text-[11px] leading-[17px] text-muted-foreground"
                    >
                      {label}
                    </div>
                  ))}
                </div>

                <div className="flex gap-[3px]">
                  {calendar.weeks.map((week, weekIndex) => (
                    <div key={weekIndex} className="flex flex-col gap-[3px]">
                      {week.map((day) => {
                        const key = dayKey(day);
                        const count = byDay.get(key)?.length ?? 0;
                        const future = day.getTime() > calendar.today.getTime();
                        if (future) return <span key={key} className="size-[17px]" aria-hidden />;

                        const label = `${count === 0 ? "Aucune activité" : `${count} activité${count > 1 ? "s" : ""}`} · ${format(day, "EEEE d MMMM yyyy", { locale: fr })}`;
                        const isSelected = day.getTime() === selected.getTime();

                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelected(day)}
                            title={label}
                            aria-label={label}
                            aria-pressed={isSelected}
                            className={cn(
                              "size-[17px] rounded-[3px] transition-colors hover:ring-1 hover:ring-border-strong",
                              LEVELS[levelFor(count)],
                              isSelected && "ring-2 ring-foreground ring-offset-1 ring-offset-surface",
                            )}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
            <span>Moins</span>
            {LEVELS.map((level, index) => (
              <span key={index} className={cn("size-[17px] rounded-[3px]", level)} />
            ))}
            <span>Plus</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarDays className="size-4 text-primary" />
            <span className="first-letter:uppercase">{format(selected, "EEEE d MMMM yyyy", { locale: fr })}</span>
          </CardTitle>
          <CardDescription>
            {selectedEntries.length === 0
              ? "Aucune activité"
              : `${selectedEntries.length} activité${selectedEntries.length > 1 ? "s" : ""}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {selectedEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Rien ce jour-là. Clique sur un jour coloré pour voir ce qui s&apos;est passé.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-border">
              {selectedEntries.map((entry) => {
                const meta = TYPE_META[entry.type] ?? { label: entry.type, dot: "bg-muted-foreground" };
                return (
                  <Link
                    key={entry.id}
                    href={`/opportunities/${entry.applicationId}`}
                    className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0 transition-opacity hover:opacity-75"
                  >
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", meta.dot)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-foreground">{entry.summary}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {entry.companyName} · {entry.applicationTitle} ·{" "}
                        {format(new Date(entry.createdAt), "HH:mm")}
                      </span>
                    </span>
                    <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{meta.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
        <Icon className="size-4" />
      </span>
      <div>
        <p className="text-lg font-semibold leading-none tabular-nums text-foreground">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
