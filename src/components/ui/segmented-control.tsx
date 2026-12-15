import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SegmentedOption<Value extends string> = {
  value: Value;
  label: React.ReactNode;
  /** A figure after the label, in a quieter tone. */
  count?: number;
  icon?: LucideIcon;
  /** Turns the option into a link: the choice then lives in the URL. */
  href?: string;
};

/**
 * A row of mutually exclusive choices in one rounded track: the list's
 * filters, a view switch, a short either-or.
 *
 * The radii are concentric: the track is rounded-xl with a 4px padding, so
 * the selected segment is rounded-lg and follows its curve instead of
 * showing square corners inside a round frame.
 *
 * Not a client component of its own: a server page can render it with links
 * (options with href), a client one with buttons and onChange.
 */
export function SegmentedControl<Value extends string>({
  options,
  value,
  onChange,
  tone = "neutral",
  fullWidth = false,
  label,
  className,
}: {
  options: readonly SegmentedOption<Value>[];
  value: Value;
  onChange?: (value: Value) => void;
  /** neutral: the selected segment is lifted; primary: it takes the accent. */
  tone?: "neutral" | "primary";
  /** Segments share the whole width, for a control inside a narrow panel. */
  fullWidth?: boolean;
  /** Names the group for assistive technologies. */
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "max-w-full flex-wrap gap-0.5 rounded-xl border border-border bg-surface-muted/50 p-1",
        fullWidth ? "grid auto-cols-fr grid-flow-col" : "inline-flex w-fit",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const content = (
          <>
            {option.icon && <option.icon className="size-3.5 shrink-0" />}
            {option.label}
            {option.count !== undefined && (
              <span className={cn("tabular-nums", selected && tone === "primary" ? "text-primary-foreground/75" : "text-subtle-foreground")}>
                {option.count}
              </span>
            )}
          </>
        );
        const style = cn(
          "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1 text-[13px] font-medium transition-colors",
          selected
            ? tone === "primary"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-surface text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground",
        );
        return option.href ? (
          <Link key={option.value} href={option.href} aria-current={selected ? "page" : undefined} className={style}>
            {content}
          </Link>
        ) : (
          <button key={option.value} type="button" aria-pressed={selected} onClick={() => onChange?.(option.value)} className={style}>
            {content}
          </button>
        );
      })}
    </div>
  );
}
