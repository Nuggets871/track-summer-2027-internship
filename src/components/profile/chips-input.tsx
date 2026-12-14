"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A list of short words as chips, typed in the same box: Enter or a comma
 * adds, Backspace on an empty field takes the last one back, and a pasted
 * "a, b, c" becomes three chips. A comma-separated text field asked people to
 * get separators right; nobody does.
 */
export function ChipsInput({
  values,
  onChange,
  placeholder,
  "aria-label": ariaLabel,
  className,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  "aria-label": string;
  className?: string;
}) {
  const [typing, setTyping] = useState("");

  const add = (text: string) => {
    const parts = text
      .split(/[,;\n]/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const fresh = parts.filter(
      (part, index) =>
        !values.some((value) => value.toLowerCase() === part.toLowerCase()) &&
        parts.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === index,
    );
    onChange([...values, ...fresh]);
    setTyping("");
  };

  return (
    <div
      className={cn(
        "flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1.5 transition-colors hover:border-border-strong focus-within:border-primary focus-within:ring-2 focus-within:ring-ring",
        className,
      )}
    >
      {values.map((value) => (
        <span
          key={value}
          className="inline-flex animate-pop items-center gap-1 rounded-full bg-primary-soft py-0.5 pr-1 pl-2.5 text-[12.5px] font-medium text-primary-soft-foreground"
        >
          {value}
          <button
            type="button"
            onClick={() => onChange(values.filter((item) => item !== value))}
            className="flex size-4.5 items-center justify-center rounded-full transition-colors hover:bg-primary hover:text-primary-foreground"
            aria-label={`Retirer ${value}`}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={typing}
        onChange={(event) => setTyping(event.target.value)}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === ",") && !event.nativeEvent.isComposing) {
            event.preventDefault();
            add(typing);
          }
          if (event.key === "Backspace" && !typing && values.length > 0) {
            onChange(values.slice(0, -1));
          }
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text");
          if (!/[,;\n]/.test(text)) return;
          event.preventDefault();
          add(`${typing}${text}`);
        }}
        onBlur={() => typing.trim() && add(typing)}
        placeholder={values.length === 0 ? placeholder : ""}
        aria-label={ariaLabel}
        className="h-7 min-w-28 flex-1 bg-transparent px-1 text-sm text-foreground outline-none placeholder:text-muted-foreground/80"
      />
    </div>
  );
}
