import { CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AiCheck } from "@/lib/actions/ai-check-types";

/**
 * The answer to "does this key work?", under the field it was about.
 *
 * Two states, each with its own mark, so the verdict is readable at a glance
 * without reading the sentence: a tick or a cross. While the vendor is being
 * asked, this renders nothing: the button already shows it is working. The
 * reason sits under the verdict, in small type.
 */
export function AiCheckResult({ check, className }: { check: AiCheck | null; className?: string }) {
  // No pending state: the button that started the check carries the spinner
  // and the progress line ("Vérification de la clé..."). A second spinner
  // under it said the same thing twice.
  if (!check) return null;

  if (check.ok) {
    return (
      <div role="status" aria-live="polite" className={cn("flex items-start gap-2 rounded-xl bg-success-soft px-3 py-2 text-[12px] text-success-foreground", className)}>
        <CheckCircle2 className="mt-px size-4 shrink-0" />
        <span>
          <span className="font-semibold">Clé validée.</span> {check.message}
        </span>
      </div>
    );
  }

  return (
    <div role="alert" aria-live="polite" className={cn("flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-[12px] text-danger-foreground", className)}>
      <XCircle className="mt-px size-4 shrink-0" />
      <span>
        <span className="font-semibold">{check.title}.</span> {check.detail}
      </span>
    </div>
  );
}
