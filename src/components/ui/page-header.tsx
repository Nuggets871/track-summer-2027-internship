import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * The head of every page drawn after the home page: the name of the page in
 * the display face of the ambiance (the face of the big "Aujourd'hui" of the
 * home page), its count in the pill the date wears there, one line of state
 * under it, and the page's own actions on the right.
 */
export function PageHeader({
  title,
  count,
  meta,
  actions,
  above,
  children,
  className,
}: {
  title: React.ReactNode;
  /** How many of what the page lists, said once, beside its name. */
  count?: React.ReactNode;
  /** One line under the title: where the thing stands, never a recap. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** A way back, above the title (a studio returns to its application). */
  above?: React.ReactNode;
  /** What steers the page and belongs to its head: a view switch, tabs. */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-4", className)}>
      {above}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.035em] [font-style:var(--display-style)] [overflow-wrap:anywhere] sm:text-[38px]">
              {title}
            </span>
            {count !== undefined && (
              <span className="inline-flex h-6 items-center rounded-full bg-primary-soft px-2.5 text-[12px] font-medium tabular-nums text-primary-soft-foreground">
                {count}
              </span>
            )}
          </h1>
          {meta && <div className="mt-2 text-[14px] text-muted-foreground">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}
