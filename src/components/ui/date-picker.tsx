"use client";

import { useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { formatEntryDate, monthText, normalizeEntryDate, pickerMonth } from "@/lib/profile-form";

/** A quick choice under the calendar: "Aujourd'hui", "En cours"... */
export type DateShortcut = { label: string; value: string | null };

const triggerClass =
  "flex h-9 w-full items-center gap-2 rounded-md border border-border bg-surface px-3 text-left text-sm text-foreground outline-none transition-colors hover:border-border-strong focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-ring";

const ymd = (date: Date) => format(date, "yyyy-MM-dd");

/** "2027-06-15" as a local date: `new Date("2027-06-15")` would be UTC
 * midnight, the day before in the Americas. */
function parseYmd(value: string | null | undefined): Date | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

function Shortcuts({ shortcuts, onPick }: { shortcuts: DateShortcut[]; onPick: (value: string | null) => void }) {
  if (shortcuts.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
      {shortcuts.map((shortcut) => (
        <button
          key={shortcut.label}
          type="button"
          onClick={() => onPick(shortcut.value)}
          className="rounded-full bg-surface-muted px-2.5 py-1 text-[12px] font-semibold text-foreground transition-colors hover:bg-primary-soft hover:text-primary-soft-foreground"
        >
          {shortcut.label}
        </button>
      ))}
    </div>
  );
}

function NavButton({ direction, onClick, label }: { direction: "prev" | "next"; onClick: () => void; label: string }) {
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
    >
      <Icon className="size-4" />
    </button>
  );
}

/**
 * A day, picked on a calendar (`YYYY-MM-DD`), with shortcuts for the usual
 * answers so most people never page through months.
 */
export function DatePicker({
  value,
  onChange,
  placeholder,
  shortcuts = [],
  min,
  "aria-label": ariaLabel,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
  shortcuts?: DateShortcut[];
  /** Days before this one cannot be picked. */
  min?: string | null;
  "aria-label"?: string;
}) {
  const selected = parseYmd(value);
  const minimum = parseYmd(min);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(selected ?? minimum ?? new Date()));
  const today = new Date();

  const days = eachDayOfInterval({
    start: startOfWeek(month, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  const pick = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setMonth(startOfMonth(selected ?? minimum ?? new Date()));
        setOpen(next);
      }}
    >
      <PopoverTrigger className={triggerClass} aria-label={ariaLabel}>
        <CalendarDays className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
        <span className={cn("truncate", !selected && "text-muted-foreground/80")}>
          {selected ? format(selected, "EEEE d MMMM yyyy", { locale: fr }) : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[296px] rounded-2xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <NavButton direction="prev" label="Mois précédent" onClick={() => setMonth((current) => addMonths(current, -1))} />
          <span className="text-[13px] font-semibold capitalize text-foreground">{format(month, "MMMM yyyy", { locale: fr })}</span>
          <NavButton direction="next" label="Mois suivant" onClick={() => setMonth((current) => addMonths(current, 1))} />
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {["lu", "ma", "me", "je", "ve", "sa", "di"].map((day) => (
            <span key={day} className="pb-1 text-[10.5px] font-semibold uppercase text-subtle-foreground">
              {day}
            </span>
          ))}
          {days.map((day) => {
            const disabled = minimum ? day < minimum : false;
            const isSelected = selected ? isSameDay(day, selected) : false;
            return (
              <button
                key={day.toISOString()}
                type="button"
                disabled={disabled}
                onClick={() => pick(ymd(day))}
                className={cn(
                  "flex h-8 items-center justify-center rounded-lg text-[12.5px] tabular-nums transition-colors disabled:opacity-30",
                  isSelected
                    ? "bg-primary font-semibold text-primary-foreground"
                    : isSameDay(day, today)
                      ? "font-semibold text-primary ring-1 ring-primary/50 ring-inset hover:bg-primary-soft"
                      : isSameMonth(day, month)
                        ? "text-foreground hover:bg-surface-hover"
                        : "text-subtle-foreground/60 hover:bg-surface-hover",
                )}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
        <Shortcuts shortcuts={shortcuts} onPick={pick} />
      </PopoverContent>
    </Popover>
  );
}

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/**
 * A month of a path entry ("09/2024"), picked on a year of twelve months.
 * A CV gives months, not days, so a day picker would ask for a precision
 * nobody has. The year alone stays possible, and a date typed as free text
 * before ("été 2024") is shown as is until another one is picked.
 */
export function MonthPicker({
  value,
  onChange,
  placeholder,
  emptyLabel,
  shortcuts = [],
  min,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** What an empty value means here, e.g. "En cours" for an end date. */
  emptyLabel?: string;
  shortcuts?: DateShortcut[];
  /** The months before this path date cannot be picked. */
  min?: string;
  "aria-label"?: string;
}) {
  const current = pickerMonth(value);
  const minimum = min ? pickerMonth(min) : null;
  const now = new Date();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(current?.year ?? minimum?.year ?? now.getFullYear());

  const display = value.trim() ? formatEntryDate(normalizeEntryDate(value)) : null;
  const pick = (next: string | null) => {
    onChange(next ?? "");
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setYear(current?.year ?? minimum?.year ?? now.getFullYear());
        setOpen(next);
      }}
    >
      <PopoverTrigger className={triggerClass} aria-label={ariaLabel}>
        <CalendarDays className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
        <span className={cn("truncate", !display && !emptyLabel && "text-muted-foreground/80", !display && emptyLabel && "font-medium text-primary-soft-foreground")}>
          {display ?? emptyLabel ?? placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[264px] rounded-2xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <NavButton direction="prev" label="Année précédente" onClick={() => setYear((y) => y - 1)} />
          <button
            type="button"
            onClick={() => pick(monthText(year, null))}
            className={cn(
              "rounded-lg px-2 py-0.5 text-[13px] font-semibold tabular-nums transition-colors hover:bg-surface-hover",
              current?.year === year && current.month === null ? "bg-primary text-primary-foreground hover:bg-primary-hover" : "text-foreground",
            )}
            aria-label={`L'année ${year} seule`}
          >
            {year}
          </button>
          <NavButton direction="next" label="Année suivante" onClick={() => setYear((y) => y + 1)} />
        </div>
        <div className="grid grid-cols-3 gap-1">
          {MONTHS.map((label, index) => {
            const month = index + 1;
            const isSelected = current?.year === year && current.month === month;
            const isNow = now.getFullYear() === year && now.getMonth() === index;
            const disabled = minimum ? year * 12 + month < minimum.year * 12 + (minimum.month ?? 1) : false;
            return (
              <button
                key={label}
                type="button"
                disabled={disabled}
                onClick={() => pick(monthText(year, month))}
                className={cn(
                  "h-9 rounded-lg text-[12.5px] font-medium transition-colors disabled:opacity-30",
                  isSelected
                    ? "bg-primary font-semibold text-primary-foreground"
                    : isNow
                      ? "text-primary ring-1 ring-primary/50 ring-inset hover:bg-primary-soft"
                      : "text-foreground hover:bg-surface-hover",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        <Shortcuts shortcuts={shortcuts} onPick={pick} />
      </PopoverContent>
    </Popover>
  );
}

/** "This month" in the form's notation, for shortcuts. */
export const thisMonth = (today = new Date()) => monthText(today.getFullYear(), today.getMonth() + 1);
