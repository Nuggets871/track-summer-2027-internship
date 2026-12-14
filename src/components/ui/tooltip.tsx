"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

/**
 * The app's tooltip bubble: dark on a light page and light on a dark one,
 * with an arrow pointing at its trigger, so it reads as part of the interface
 * rather than as the browser's grey `title` box.
 */
export function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(
          "z-[60] max-w-64 rounded-lg bg-foreground px-2.5 py-1.5 text-[12px] leading-snug font-medium text-background shadow-[0_8px_24px_-10px_rgb(0_0_0/0.45)] data-[state=closed]:animate-none data-[state=delayed-open]:animate-tooltip-in data-[state=instant-open]:animate-tooltip-in",
          className,
        )}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className="fill-foreground" width={10} height={5} />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

/**
 * A styled tooltip around one element, in place of a `title` attribute:
 *
 *   <Hint label="Modifier"><button>...</button></Hint>
 *
 * The child must accept a ref (a button, a link, a span). Nothing is shown
 * when `label` is empty, so a caller can pass a conditional text as is.
 */
export function Hint({
  label,
  side = "top",
  children,
}: {
  label: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  children: React.ReactElement;
}) {
  if (!label) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
