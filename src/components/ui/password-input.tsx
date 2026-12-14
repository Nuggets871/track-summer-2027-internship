"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/tooltip";

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /**
   * Draws the toggle as a labelled button inside the field instead of the
   * eye icon alone, for screens where the visitor has not signed in yet and
   * has to find the control without hovering.
   */
  withLabel?: boolean;
};

/**
 * A password field with a show/hide button.
 *
 * Typing a long password blind is the usual reason people pick a short one,
 * so every password field in the app lets the user look at what they typed.
 * The button is a real toggle (aria-pressed, an explicit label) and the field
 * keeps password-manager autofill working through `autoComplete`.
 */
export function PasswordInput({ id, className, withLabel = false, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const label = visible ? "Masquer" : "Voir";

  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        className={cn(withLabel ? "pr-20" : "pr-10", className)}
        {...props}
      />
      <Hint label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
      <button
        type="button"
        aria-controls={id}
        aria-pressed={visible}
        aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        onClick={() => setVisible((current) => !current)}
        className={cn(
          "absolute top-1/2 flex -translate-y-1/2 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-ring",
          withLabel
            ? "right-1.5 h-6 gap-1.5 rounded-md px-2 text-[12px] font-medium text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            : "right-1 size-7 rounded-lg text-subtle-foreground hover:bg-surface-hover hover:text-foreground",
        )}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        {withLabel && <span aria-hidden>{label}</span>}
      </button>
      </Hint>
    </div>
  );
}
