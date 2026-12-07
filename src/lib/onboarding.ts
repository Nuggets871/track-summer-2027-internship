import { prisma } from "@/lib/prisma";
import { resolveAiConfig } from "@/lib/ai/config";
import { safeJsonParse } from "@/lib/utils";

/**
 * The first-run journey: from a new account to a first ready application.
 *
 * Four steps, shown as the four tabs of the student's application folder.
 * Each one is read from the data it produces, never from a step counter, so
 * a CV imported from the profile or a key saved in the settings counts just
 * the same, and the journey always resumes where the account really is.
 * Only two moments are stored on the user: finished and hidden.
 */

export const ONBOARDING_STEPS = ["cv", "ai", "offer", "application"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const ONBOARDING_STEP_PATHS: Record<OnboardingStep, string> = {
  cv: "/bienvenue/cv",
  ai: "/bienvenue/ia",
  offer: "/bienvenue/offre",
  application: "/bienvenue/candidature",
};

export const ONBOARDING_STEP_LABELS: Record<OnboardingStep, string> = {
  cv: "CV",
  ai: "IA",
  offer: "Offre",
  application: "Lettre",
};

export type OnboardingFacts = {
  cvRawText: string | null;
  headline: string | null;
  skills: string | null;
  aiReady: boolean;
  /** The most recent offer still in the list, if any. */
  latestApplicationId: string | null;
  /** An offer that has both its cover letter and its generated CV. */
  readyApplicationId: string | null;
  completedAt: Date | null;
  dismissedAt: Date | null;
};

export type OnboardingState = {
  steps: Record<OnboardingStep, { done: boolean; href: string }>;
  /** The first step not done yet, or null once all four are. */
  current: OnboardingStep | null;
  /** The offer the last two steps work on. */
  applicationId: string | null;
  readyApplicationId: string | null;
  completed: boolean;
  dismissed: boolean;
  /** Whether sign-in and the home page should still lead to the journey. */
  pending: boolean;
};

/** A CV counts once its text is in, or once the "no CV at hand" form gave a
 * title and some skills: that is what the score and the documents need. */
function hasCv(facts: OnboardingFacts): boolean {
  if (facts.cvRawText?.trim()) return true;
  return Boolean(facts.headline?.trim()) && safeJsonParse<string[]>(facts.skills, []).length > 0;
}

export function computeOnboardingState(facts: OnboardingFacts): OnboardingState {
  const done: Record<OnboardingStep, boolean> = {
    cv: hasCv(facts),
    ai: facts.aiReady,
    offer: facts.latestApplicationId !== null,
    application: facts.readyApplicationId !== null,
  };
  const steps = Object.fromEntries(
    ONBOARDING_STEPS.map((step) => [step, { done: done[step], href: ONBOARDING_STEP_PATHS[step] }]),
  ) as OnboardingState["steps"];
  const current = ONBOARDING_STEPS.find((step) => !done[step]) ?? null;
  const completed = facts.completedAt !== null || current === null;
  const dismissed = facts.dismissedAt !== null;
  return {
    steps,
    current,
    applicationId: facts.readyApplicationId ?? facts.latestApplicationId,
    readyApplicationId: facts.readyApplicationId,
    completed,
    dismissed,
    pending: !completed && !dismissed,
  };
}

async function loadFacts(userId: string): Promise<OnboardingFacts> {
  const activeOffer = { userId, deletedAt: null };
  const [user, setting, latest, ready] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { cvRawText: true, headline: true, skills: true, onboardingCompletedAt: true, onboardingDismissedAt: true },
    }),
    prisma.setting.findUnique({ where: { userId } }),
    prisma.application.findFirst({ where: activeOffer, orderBy: { createdAt: "desc" }, select: { id: true } }),
    prisma.application.findFirst({
      where: { ...activeOffer, coverLetter: { isNot: null }, generatedCv: { isNot: null } },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
  ]);
  return {
    cvRawText: user.cvRawText,
    headline: user.headline,
    skills: user.skills,
    aiReady: resolveAiConfig(setting, { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY }).ready,
    latestApplicationId: latest?.id ?? null,
    readyApplicationId: ready?.id ?? null,
    completedAt: user.onboardingCompletedAt,
    dismissedAt: user.onboardingDismissedAt,
  };
}

/**
 * The journey state of an account. The first time all four steps are found
 * done, the finishing moment is written, so a later change (a key deleted, an
 * offer moved to the bin) does not send a finished account back through it.
 */
export async function getOnboardingState(userId: string): Promise<OnboardingState> {
  const facts = await loadFacts(userId);
  const state = computeOnboardingState(facts);
  if (state.current === null && facts.completedAt === null) {
    await prisma.user.update({ where: { id: userId }, data: { onboardingCompletedAt: new Date() } });
  }
  return state;
}

/** Where sign-in leads: the journey while it is pending, the home page after. */
export async function landingPathAfterSignIn(userId: string): Promise<string> {
  const state = await getOnboardingState(userId);
  return state.pending ? "/bienvenue" : "/";
}
