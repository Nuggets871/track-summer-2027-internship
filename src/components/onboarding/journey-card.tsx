import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dismissOnboarding } from "@/lib/actions/onboarding";
import { ONBOARDING_STEPS, ONBOARDING_STEP_LABELS, type OnboardingState, type OnboardingStep } from "@/lib/onboarding";
import { Plume } from "@/components/onboarding/plume";
import { cn } from "@/lib/utils";
import "./onboarding.css";

const TITLES = ["Ton dossier t'attend.", "Ton dossier prend forme.", "Ton dossier est à moitié prêt.", "Plus qu'une étape."];

const ACTIONS: Record<OnboardingStep, string> = {
  cv: "Ajouter mon CV",
  ai: "Réveiller Plume",
  offer: "Ajouter ma première offre",
  application: "Écrire ma candidature",
};

/**
 * A band on top of the home page while the folder is not complete: Plume,
 * the four steps and the one thing to do next. The rest of the page stays
 * under it, so a new account sees its home right away.
 */
export function JourneyCard({ state }: { state: OnboardingState }) {
  const current = state.current ?? "application";
  const doneCount = ONBOARDING_STEPS.filter((step) => state.steps[step].done).length;

  return (
    <section
      aria-label="Ton dossier"
      className="onb grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 overflow-hidden rounded-[22px] border border-border bg-surface p-3 pr-4 sm:grid-cols-[88px_minmax(0,1fr)_auto] sm:pr-5"
    >
      <div className="onb-stage row-span-2 h-[72px] rounded-2xl sm:row-span-1 sm:h-[88px]">
        <span className="onb-hop mt-1.5 block">
          <Plume mood="happy" width={46} />
        </span>
      </div>
      <div className="min-w-0">
        <h2 className="text-[17px] font-bold leading-tight tracking-[-0.02em]">{TITLES[doneCount] ?? TITLES[3]}</h2>
        <ol className="mt-2 flex flex-wrap gap-1.5">
          {ONBOARDING_STEPS.map((step) => {
            const done = state.steps[step].done;
            return (
              <li
                key={step}
                className={cn(
                  "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium",
                  done && "bg-primary text-primary-foreground",
                  !done && step === current && "bg-primary-soft text-primary-soft-foreground ring-1 ring-primary/40",
                  !done && step !== current && "bg-surface-muted text-muted-foreground",
                )}
              >
                {done && <Check className="size-3" strokeWidth={3} />}
                {ONBOARDING_STEP_LABELS[step]}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        <Button asChild>
          <Link href={state.steps[current].href}>{ACTIONS[current]}</Link>
        </Button>
        <form action={dismissOnboarding}>
          <button type="submit" className="rounded-[10px] px-2.5 py-1.5 text-[13px] font-medium text-muted-foreground hover:bg-surface-muted">
            Masquer
          </button>
        </form>
      </div>
    </section>
  );
}
