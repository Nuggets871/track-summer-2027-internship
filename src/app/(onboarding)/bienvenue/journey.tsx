import { requireUser } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { getOnboardingState, ONBOARDING_STEPS, type OnboardingState, type OnboardingStep } from "@/lib/onboarding";
import { journeyTabs, type FolderTab } from "@/components/onboarding/folder-scene";

/** What every step page needs: who is there, and how far the folder is. */
export async function loadJourney(step: OnboardingStep): Promise<{
  userId: string;
  firstName: string;
  state: OnboardingState;
  tabs: FolderTab[];
  label: string;
}> {
  const user = await requireUser();
  const [state, profile] = await Promise.all([
    getOnboardingState(user.id),
    prisma.user.findUnique({ where: { id: user.id }, select: { firstName: true, name: true } }),
  ]);
  const firstName = profile?.firstName?.trim() || profile?.name?.trim().split(/\s+/)[0] || "";
  return {
    userId: user.id,
    firstName,
    state,
    // The steps already done are ticked, the one on screen waves.
    tabs: journeyTabs(ONBOARDING_STEPS.map((name) => state.steps[name].done), ONBOARDING_STEPS.indexOf(step)),
    label: firstName ? `Dossier de ${firstName}` : "Ton dossier",
  };
}
