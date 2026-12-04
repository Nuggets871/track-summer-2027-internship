import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A bordered block whose body is a list: rows run edge to edge and only the
 * outer frame is drawn, the way Linear or GitHub group items. Rounded like the
 * rest of the app so it reads as one of its cards.
 */
export function SectionList({
  title,
  count,
  description,
  actions,
  icon: Icon,
  muted = false,
  plain = false,
  id,
  className,
  children,
}: {
  title: React.ReactNode;
  count?: number;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  /** Second-tier blocks drop the frame and read as a plain list. */
  muted?: boolean;
  /** Form building blocks read as signposts: a quiet title above the fields,
   * with no frame competing with the inputs themselves. */
  plain?: boolean;
  /** Anchor the profile links land on (`/profile#experiences`). */
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn("flex min-w-0 scroll-mt-6 flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-0.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <h2 className="flex shrink-0 items-center gap-2 text-sm font-semibold text-foreground">
            {Icon && <Icon className="size-4 text-muted-foreground" />}
            {title}
            {count !== undefined && <span className="text-xs font-medium tabular-nums text-muted-foreground">{count}</span>}
          </h2>
          {description && <p className="truncate text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div
        className={cn(
          "overflow-hidden rounded-2xl",
          plain && "rounded-xl",
          plain
            ? "border border-border bg-surface px-4 py-4"
            : muted
              ? "border border-transparent"
              : "border border-border bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
        )}
      >
        {children}
      </div>
    </section>
  );
}
