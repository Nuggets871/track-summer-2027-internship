import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-medium",
  {
    variants: {
      variant: {
        default: "bg-surface-muted text-muted-foreground border-transparent",
        primary: "bg-primary-soft text-primary-soft-foreground border-transparent",
        success: "bg-success-soft text-success-foreground border-transparent",
        warning: "bg-warning-soft text-warning-foreground border-transparent",
        danger: "bg-danger-soft text-danger-foreground border-transparent",
        info: "bg-info-soft text-info-foreground border-transparent",
        outline: "bg-transparent text-muted-foreground border-border",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dotColor?: string;
}

export function Badge({ className, variant, dotColor, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dotColor && <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: dotColor }} />}
      {children}
    </span>
  );
}
