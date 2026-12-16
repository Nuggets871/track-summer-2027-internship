import * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  size = "default",
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** "sm" keeps a small card's height in check (say, a list with nothing in it). */
  size?: "sm" | "default";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-[20px] bg-surface-muted/50 text-center",
        size === "sm" ? "gap-1 px-4 py-6" : "py-14",
        className,
      )}
    >
      {Icon && (
        <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary-soft text-display-accent">
          <Icon className="size-5" />
        </div>
      )}
      <p className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
