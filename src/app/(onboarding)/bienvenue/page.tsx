import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { getOnboardingState } from "@/lib/onboarding";

/**
 * The journey's entrance: straight to the first step not done yet, or to the
 * home page once the folder is complete. Sign-up, sign-in and the home card
 * all point here, so none of them needs to know which step comes next.
 */
export default async function WelcomePage() {
  const user = await requireUser();
  const state = await getOnboardingState(user.id);
  redirect(state.current ? state.steps[state.current].href : "/");
}
