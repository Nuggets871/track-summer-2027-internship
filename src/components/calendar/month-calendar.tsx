"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { fr } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type CalendarEventKind = "DEADLINE" | "NEXT_ACTION" | "APPLIED";

export type CalendarEventDto = {
  id: string;
  /** ISO string: the browser groups by its own local day. */
  date: string;
  kind: CalendarEventKind;
  label: string;
  href: string;
};

const KIND: Record<CalendarEventKind, { label: string; dot: string; text: string }> = {
  DEADLINE: { label: "Deadline", dot: "bg-danger", text: "text-danger" },
  NEXT_ACTION: { label: "À faire", dot: "bg-primary", text: "text-primary" },
  APPLIED: { label: "Envoyée", dot: "bg-success", text: "text-success" },
};

const WEEKDAYS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

/**
 * A month, with the dated things the tracker knows about: deadlines, next
 * actions and sent applications.
 *
 * Deliberately a calendar, not a chart: one screen answers "what is coming and
 * when", the way a paper planner would, without a contribution graph above it.
 */
export function MonthCalendar({ events }: { events: CalendarEventDto[] }) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const [month, setMonth] = useState(() => startOfMonth(today));
  const [selected, setSelected] = useState(() => today);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEventDto[]>();
    for (const event of events) {
      const key = dayKey(new Date(event.date));
      const list = map.get(key) ?? [];
      list.push(event);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [month]);

  const weeks = useMemo(() => {
    const rows: Date[][] = [];
    for (let index = 0; index < days.length; index += 7) rows.push(days.slice(index, index + 7));
    return rows;
  }, [days]);

  const selectedEvents = byDay.get(dayKey(selected)) ?? [];
  const monthEventCount = useMemo(
    () => events.filter((event) => isSameMonth(new Date(event.date), month)).length,
    [events, month],
  );

  const goToday = () => {
    setMonth(startOfMonth(today));
    setSelected(today);
  };

  const goMonth = (next: Date) => {
    setMonth(next);
    // Keep a meaningful selection: today when the new month contains it, the
    // first of the month otherwise.
    setSelected(isSameMonth(today, next) ? today : startOfMonth(next));
  };

  // The month takes the room it is given and the day panel stays a readable
  // column beside it; both stretch to the page width.
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
      <section className="rounded-[22px] border border-border/70 bg-surface p-3 shadow-[var(--panel-shadow)] sm:p-5">
        <header className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Mois précédent"
            onClick={() => goMonth(subMonths(month, 1))}
          >
            <ChevronLeft />
          </Button>

          <div className="min-w-0 flex-1 text-center">
            <h2 className="truncate text-[15px] font-semibold capitalize tracking-tight sm:text-[17px]">
              {format(month, "MMMM yyyy", { locale: fr })}
            </h2>
            <p className="truncate text-[11px] text-muted-foreground sm:text-[12px]">
              {monthEventCount === 0
                ? "Rien de daté ce mois-ci"
                : `${monthEventCount} échéance${monthEventCount > 1 ? "s" : ""} ce mois-ci`}
            </p>
          </div>

          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Mois suivant"
            onClick={() => goMonth(addMonths(month, 1))}
          >
            <ChevronRight />
          </Button>

          {!isSameMonth(month, today) && (
            <Button variant="outline" size="sm" className="ml-0.5 shrink-0" onClick={goToday}>
              Aujourd&apos;hui
            </Button>
          )}
        </header>

        <div className="mt-3 sm:mt-4">
          <div className="grid grid-cols-7 pb-1">
            {WEEKDAYS.map((label) => (
              // From `sm`, a cell stacks its day number at the top left, so the
              // label shares that 22px box instead of floating above the middle.
              <div key={label} className="flex justify-center sm:justify-start sm:px-1.5">
                <span className="text-center text-[11px] font-medium text-subtle-foreground sm:w-[22px]">{label}</span>
              </div>
            ))}
          </div>

          {weeks.map((week, weekIndex) => (
            <div
              key={week[0].toISOString()}
              className={cn("grid grid-cols-7", weekIndex > 0 && "sm:border-t sm:border-border")}
            >
              {week.map((day) => {
                const key = dayKey(day);
                const dayEvents = byDay.get(key) ?? [];
                const inMonth = isSameMonth(day, month);
                const isToday = isSameDay(day, today);
                const isSelected = isSameDay(day, selected);
                const label = `${format(day, "EEEE d MMMM yyyy", { locale: fr })} · ${
                  dayEvents.length === 0 ? "aucune échéance" : `${dayEvents.length} échéance${dayEvents.length > 1 ? "s" : ""}`
                }`;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelected(day)}
                    aria-pressed={isSelected}
                    aria-label={label}
                    className={cn(
                      "flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg transition-colors sm:h-16 sm:items-start sm:justify-start sm:gap-1 sm:rounded-none sm:p-1.5",
                      "hover:bg-surface-hover",
                      !inMonth && "opacity-35",
                    )}
                  >
                    {/* One circle carries the state: filled for today, soft for
                        the selected day. A tinted cell on a phone turned into a
                        large empty rectangle. */}
                    <span
                      className={cn(
                        "flex size-7 items-center justify-center rounded-full text-[12px] tabular-nums sm:size-[22px]",
                        isToday && "bg-primary font-semibold text-primary-foreground",
                        !isToday && isSelected && "bg-primary-soft font-semibold text-primary-soft-foreground",
                        !isToday && !isSelected && "text-foreground",
                      )}
                    >
                      {format(day, "d")}
                    </span>

                    <span className="flex h-1.5 items-center gap-1">
                      {dayEvents.slice(0, 3).map((event) => (
                        <span key={event.id} className={cn("size-1.5 rounded-full", KIND[event.kind].dot)} />
                      ))}
                      {dayEvents.length > 3 && (
                        <span className="text-[10px] font-medium text-muted-foreground">+{dayEvents.length - 3}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <ul className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-border pt-2.5">
          {(Object.keys(KIND) as CalendarEventKind[]).map((kind) => (
            <li key={kind} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className={cn("size-1.5 rounded-full", KIND[kind].dot)} />
              {KIND[kind].label}
            </li>
          ))}
        </ul>
      </section>

      <aside className="flex h-fit flex-col rounded-[22px] border border-border/70 bg-surface shadow-[var(--panel-shadow)] lg:sticky lg:top-6">
        <header className="flex items-center gap-2 border-b border-border px-4 py-3">
          <CalendarDays className="size-4 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold first-letter:uppercase">
              {format(selected, "EEEE d MMMM", { locale: fr })}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {selectedEvents.length === 0
                ? "Aucune échéance"
                : `${selectedEvents.length} échéance${selectedEvents.length > 1 ? "s" : ""}`}
            </p>
          </div>
          {!isSameDay(selected, today) && (
            <Button variant="ghost" size="sm" onClick={() => setSelected(today)}>
              Aujourd&apos;hui
            </Button>
          )}
        </header>

        {selectedEvents.length === 0 ? (
          <p className="px-4 py-6 text-[12.5px] leading-relaxed text-muted-foreground">
            Rien de daté ce jour-là. Les deadlines et relances d&apos;une candidature apparaissent ici.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {selectedEvents.map((event) => (
              <li key={event.id}>
                <Link
                  href={event.href}
                  className="group flex items-start gap-2.5 px-4 py-2.5 transition-colors hover:bg-surface-hover"
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", KIND[event.kind].dot)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-medium text-muted-foreground">{KIND[event.kind].label}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-foreground">{event.label}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
