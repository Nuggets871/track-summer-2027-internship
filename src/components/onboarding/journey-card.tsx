import Link from "next/link";
import { Button } from "@/components/ui/button";
import { dismissOnboarding } from "@/lib/actions/onboarding";
import { ONBOARDING_STEPS, type OnboardingState, type OnboardingStep } from "@/lib/onboarding";
import { At, Folder, Sheet, journeyTabs } from "@/components/onboarding/folder-scene";
import { Plume } from "@/components/onboarding/plume";

const TITLES = ["Ton dossier t'attend.", "Ton dossier prend forme.", "Ton dossier est à moitié prêt.", "Plus qu'une étape."];

const ACTIONS: Record<OnboardingStep, string> = {
  cv: "Ajouter mon CV",
  ai: "Réveiller Plume",
  offer: "Ajouter ma première offre",
  application: "Écrire ma candidature",
};

/**
 * The home page of an account whose folder is not complete: one card, the
 * folder as it stands and the one thing to do next. It replaces the level,
 * the streak and the empty lists, which would only show zeros.
 */
export function JourneyCard({ state, label }: { state: OnboardingState; label: string }) {
  const current = state.current ?? "application";
  const doneCount = ONBOARDING_STEPS.filter((step) => state.steps[step].done).length;
  const tabs = journeyTabs(
    ONBOARDING_STEPS.map((step) => state.steps[step].done),
    ONBOARDING_STEPS.indexOf(current),
  );

  return (
    <section className="onb grid overflow-hidden rounded-3xl border border-border bg-surface sm:grid-cols-[260px_minmax(0,1fr)]">
      <div className="onb-stage h-[220px] sm:h-full sm:min-h-[240px]">
        <div style={{ width: 231, height: 220 }}>
          <Folder tabs={tabs} label={label} style={{ transform: "scale(.55)", transformOrigin: "top left", marginTop: 0 }}>
            <Sheet left={66} top={120} rotate={-6} />
            <At left={226} top={104} className="onb-hop">
              <Plume mood="happy" />
            </At>
          </Folder>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-5 p-6 sm:p-8">
        <h2 className="text-[28px] font-extrabold leading-[1.05] tracking-[-0.03em]">{TITLES[doneCount] ?? TITLES[3]}</h2>
        <div className="flex flex-wrap items-center gap-4">
          <Button size="lg" asChild>
            <Link href={state.steps[current].href}>{ACTIONS[current]}</Link>
          </Button>
          <form action={dismissOnboarding}>
            <button type="submit" className="rounded-[10px] px-2.5 py-1.5 text-[13px] font-medium text-muted-foreground hover:bg-surface-muted">
              Masquer
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
