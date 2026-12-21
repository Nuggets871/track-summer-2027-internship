"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A textarea that is as tall as its text.
 *
 * Long answers (a presentation, a job description, a reference letter) grow
 * with what is typed and shrink back when text is removed, so nothing hides
 * behind an inner scrollbar and nothing is cut off by a fixed `rows` count
 * that guessed wrong. Height is written directly on the element: re-rendering
 * the same text never fights an intermediate value.
 */
export const AutoTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
    /** Height of an empty field, in pixels. */
    minRows?: number;
    /** Above this height the field scrolls instead of stretching the page. */
    maxHeight?: number;
  }
>(({ className, minRows = 3, maxHeight = 360, style, onInput, ...props }, forwardedRef) => {
  const ownRef = React.useRef<HTMLTextAreaElement>(null);

  const fit = React.useCallback(() => {
    const element = ownRef.current;
    if (!element) return;
    element.style.height = "auto";
    const contentHeight = element.scrollHeight;
    element.style.height = `${Math.min(contentHeight, maxHeight)}px`;
    // The scrollbar only exists once the text is taller than the field may
    // be: without it, everything past maxHeight was out of reach.
    element.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden";
  }, [maxHeight]);

  // On mount for pre-filled text (a value restored from the draft), and again
  // when the value changes from outside (reset, CV import, a programmatic set).
  React.useLayoutEffect(() => {
    fit();
  }, [fit, props.value]);

  return (
    <textarea
      ref={(node) => {
        ownRef.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      }}
      rows={minRows}
      onInput={(event) => {
        fit();
        onInput?.(event);
      }}
      style={{ ...style, maxHeight }}
      className={cn(
        "flex w-full resize-none rounded-md border border-border bg-surface px-3 py-2 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/80 outline-none transition-colors hover:border-border-strong focus:border-primary focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
});
AutoTextarea.displayName = "AutoTextarea";
