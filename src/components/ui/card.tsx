import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A panel is a quiet surface: rounded like the blocks of the home page, a
 * faint edge and a soft shadow in the light (--panel-shadow), its own tone in
 * the dark. Sections inside are told apart by spacing and rules, never by
 * another frame.
 */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[22px] border border-border/70 bg-surface shadow-[var(--panel-shadow)]", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 pt-5 pb-1 sm:px-6 [&>p]:w-full", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-[17px] font-semibold tracking-[-0.015em] text-foreground", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-[13px] text-muted-foreground", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 sm:p-6", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center gap-2 px-5 pb-5 sm:px-6", className)} {...props} />;
}
