import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/tooltip";

/**
 * Progress visuals.
 *
 * Small, hand-drawn shapes instead of a chart library: a ring for the weekly
 * goal, a flame for the streak, a bar for the level. They carry meaning, so
 * they are drawn once here and reused rather than reinvented per screen.
 */

export function GoalRing({
  ratio,
  size = 96,
  label,
  caption,
  className,
}: {
  ratio: number;
  size?: number;
  label: string;
  caption?: string;
  className?: string;
}) {
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, ratio));
  const offset = circumference * (1 - clamped);
  const complete = clamped >= 1;

  return (
    <div className={cn("relative inline-flex items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-surface-muted)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={complete ? "var(--color-accent)" : "var(--color-primary)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-bold tabular-nums leading-none">{label}</span>
        {caption && <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{caption}</span>}
      </div>
    </div>
  );
}

export function StreakFlame({ days, doneToday }: { days: number; doneToday: boolean }) {
  return (
    <Hint label={doneToday ? "Série tenue aujourd'hui" : "Une action utile aujourd'hui maintient la série"}>
    <div
      className={cn(
        "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-bold tabular-nums",
        days > 0 ? "bg-accent-soft text-accent-foreground" : "bg-surface-muted text-muted-foreground",
      )}
    >
      <svg viewBox="0 0 24 24" className={cn("size-4", days > 0 && "text-accent")} aria-hidden>
        <path
          fill="currentColor"
          d="M12 2c.5 3.2-1.1 4.4-2.3 5.8C8.3 9.4 7 10.9 7 13.4A5 5 0 0 0 17 13.5c0-1.6-.6-2.9-1.4-4.1-.4-.6-.3-1.2.2-1.6.9-.7 1.4-1.7 1.4-2.8-1.3.6-2.3 1.5-3 2.4C13.6 5.1 12.8 3.4 12 2Z"
        />
        <path fill="currentColor" opacity=".55" d="M12 22a3.4 3.4 0 0 0 3.4-3.4c0-2-1.6-3.2-2.2-4.6-.6 1.4-2.2 2.6-2.2 4.6A3.4 3.4 0 0 0 12 22Z" />
      </svg>
      {days}
    </div>
    </Hint>
  );
}

export function LevelBar({
  levelName,
  levelNumber,
  ratio,
  xp,
  nextXp,
}: {
  levelName: string;
  levelNumber: number;
  ratio: number;
  xp: number;
  nextXp: number | null;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] font-semibold">
          Niveau {levelNumber} · {levelName}
        </span>
        <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">
          {nextXp === null ? `${xp} XP` : `${xp} / ${nextXp} XP`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%` }}
        />
      </div>
    </div>
  );
}

export function BadgeTile({
  name,
  description,
  earned,
  className,
}: {
  name: string;
  description: string;
  earned: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3",
        earned ? "border-accent/40 bg-accent-soft/40" : "border-border bg-surface-muted/40",
        className,
      )}
    >
      <div
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          earned ? "bg-accent text-accent-foreground" : "bg-surface-muted text-subtle-foreground",
        )}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" className="size-4">
          <path
            fill="currentColor"
            d="M12 2.5 14.6 8l6 .8-4.4 4.2 1.1 6-5.3-2.9L6.7 19l1.1-6L3.4 8.8l6-.8L12 2.5Z"
          />
        </svg>
      </div>
      <div className="min-w-0">
        <p className={cn("text-[13px] font-semibold", earned ? "text-foreground" : "text-muted-foreground")}>{name}</p>
        <p className="text-[12px] leading-snug text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}
