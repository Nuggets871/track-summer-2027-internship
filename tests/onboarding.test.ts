/**
 * The first-run journey reads its steps from the data, and stores only when it
 * was finished or hidden.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installSessionMock, signInAs, signOutInTest } from "./session-harness";
import { resetTestDatabase } from "./test-database";
import { computeOnboardingState, type OnboardingFacts } from "@/lib/onboarding";

installSessionMock();
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${url};307;` });
  },
}));

beforeAll(() => {
  resetTestDatabase();
});

afterEach(() => {
  signOutInTest();
});

const fresh: OnboardingFacts = {
  cvRawText: null,
  headline: null,
  skills: null,
  aiReady: false,
  latestApplicationId: null,
  readyApplicationId: null,
  completedAt: null,
  dismissedAt: null,
};

describe("computeOnboardingState", () => {
  it("starts a new account on the CV step", () => {
    const state = computeOnboardingState(fresh);
    expect(state.current).toBe("cv");
    expect(state.pending).toBe(true);
    expect(state.steps.cv).toEqual({ done: false, href: "/bienvenue/cv" });
  });

  it("counts a CV text, or a title with skills typed without a CV", () => {
    expect(computeOnboardingState({ ...fresh, cvRawText: "Camille Rey, étudiante" }).steps.cv.done).toBe(true);
    expect(computeOnboardingState({ ...fresh, headline: "Développeuse web", skills: '["React"]' }).steps.cv.done).toBe(true);
    expect(computeOnboardingState({ ...fresh, headline: "Développeuse web", skills: "[]" }).steps.cv.done).toBe(false);
  });

  it("moves to the first step not done, even when a later one is", () => {
    const state = computeOnboardingState({ ...fresh, cvRawText: "CV", latestApplicationId: "offer" });
    expect(state.current).toBe("ai");
    expect(state.steps.offer.done).toBe(true);
    expect(state.applicationId).toBe("offer");
  });

  it("is finished once an application is ready, and stops being pending", () => {
    const state = computeOnboardingState({ ...fresh, cvRawText: "CV", aiReady: true, latestApplicationId: "b", readyApplicationId: "a" });
    expect(state.current).toBeNull();
    expect(state.completed).toBe(true);
    expect(state.pending).toBe(false);
    expect(state.applicationId).toBe("a");
  });

  it("stays finished when a step is undone later, and hidden when dismissed", () => {
    expect(computeOnboardingState({ ...fresh, completedAt: new Date() }).pending).toBe(false);
    expect(computeOnboardingState({ ...fresh, dismissedAt: new Date() }).pending).toBe(false);
  });
});

async function newAccount(email: string) {
  const { prisma } = await import("@/lib/prisma");
  return prisma.user.create({ data: { email, passwordHash: "x", firstName: "Camille" } });
}

async function readyApplication(userId: string) {
  const { prisma } = await import("@/lib/prisma");
  const company = await prisma.company.create({ data: { name: `Northwind ${userId}` } });
  const stage = await prisma.pipelineStage.upsert({
    where: { key: "ONBOARDING_TEST" },
    update: {},
    create: { key: "ONBOARDING_TEST", label: "Sauvegardée", order: 0, isSystem: true },
  });
  const application = await prisma.application.create({
    data: { userId, title: "Stage Data Analyst", companyId: company.id, statusId: stage.id, salaryCurrency: "EUR" },
  });
  await prisma.coverLetter.create({ data: { applicationId: application.id, content: "Madame, Monsieur," } });
  await prisma.generatedCv.create({ data: { applicationId: application.id, content: "{}" } });
  return application;
}

describe("getOnboardingState", () => {
  it("writes the finishing moment the first time the folder is complete", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { getOnboardingState } = await import("@/lib/onboarding");
    const user = await newAccount("complete@example.com");
    await prisma.user.update({ where: { id: user.id }, data: { cvRawText: "CV" } });
    await prisma.setting.create({ data: { userId: user.id, aiProvider: "mistral", aiApiKey: "cle-de-test" } });
    await readyApplication(user.id);

    const state = await getOnboardingState(user.id);
    expect(state.current).toBeNull();
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.onboardingCompletedAt).not.toBeNull();
  });

  it("ignores offers in the bin", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { getOnboardingState } = await import("@/lib/onboarding");
    const user = await newAccount("bin@example.com");
    const application = await readyApplication(user.id);
    await prisma.application.update({ where: { id: application.id }, data: { deletedAt: new Date() } });

    const state = await getOnboardingState(user.id);
    expect(state.steps.offer.done).toBe(false);
    expect(state.steps.application.done).toBe(false);
  });
});

describe("sign-in and dismissal", () => {
  async function redirectTarget(run: () => Promise<unknown>): Promise<string | null> {
    try {
      await run();
      return null;
    } catch (error) {
      return ((error as { digest?: string }).digest ?? "").split(";")[2] ?? null;
    }
  }

  it("leads a pending account to the journey and a finished one home", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { landingPathAfterSignIn } = await import("@/lib/onboarding");
    const pending = await newAccount("pending@example.com");
    const finished = await newAccount("finished@example.com");
    await prisma.user.update({ where: { id: finished.id }, data: { onboardingCompletedAt: new Date() } });

    expect(await landingPathAfterSignIn(pending.id)).toBe("/bienvenue");
    expect(await landingPathAfterSignIn(finished.id)).toBe("/");
  });

  it("hides the journey for good with dismissOnboarding", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { dismissOnboarding } = await import("@/lib/actions/onboarding");
    const { landingPathAfterSignIn } = await import("@/lib/onboarding");
    const user = await newAccount("later@example.com");
    await signInAs(user.id);

    expect(await redirectTarget(dismissOnboarding)).toBe("/");
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.onboardingDismissedAt).not.toBeNull();
    expect(await landingPathAfterSignIn(user.id)).toBe("/");
  });
});

describe("saveQuickProfile, the no-CV sentence", () => {
  it("stores the title, the studies and the normalised skills, which counts as the CV step", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { saveQuickProfile } = await import("@/lib/actions/onboarding");
    const { getOnboardingState } = await import("@/lib/onboarding");
    const user = await newAccount("sans-cv@example.com");
    await signInAs(user.id);

    expect(await saveQuickProfile({ headline: " Stage développeur web ", fieldOfStudy: "Bac +3 informatique", skills: ["JavaScript", " React ", ""] })).toEqual({});
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.headline).toBe("Stage développeur web");
    expect(stored.fieldOfStudy).toBe("Bac +3 informatique");
    expect(JSON.parse(stored.skills ?? "[]")).toEqual(expect.arrayContaining(["JavaScript", "React"]));
    expect((await getOnboardingState(user.id)).steps.cv.done).toBe(true);
  });

  it("asks for a title and at least one skill", async () => {
    const { saveQuickProfile } = await import("@/lib/actions/onboarding");
    const user = await newAccount("sans-rien@example.com");
    await signInAs(user.id);
    expect((await saveQuickProfile({ headline: "", fieldOfStudy: "", skills: ["React"] })).error).toBe("Dis ce que tu cherches.");
    expect((await saveQuickProfile({ headline: "Stage", fieldOfStudy: "", skills: ["  "] })).error).toBe("Ajoute au moins une compétence.");
  });
});

describe("document language", () => {
  it("starts in French and keeps the account's choice", async () => {
    const { saveDocumentLanguage } = await import("@/lib/actions/document-language");
    const { getDocumentLanguage } = await import("@/lib/data/settings");
    const user = await newAccount("langue@example.com");
    await signInAs(user.id);

    expect(await getDocumentLanguage()).toBe("FR");
    await saveDocumentLanguage("EN");
    expect(await getDocumentLanguage()).toBe("EN");
    await expect(saveDocumentLanguage("DE")).rejects.toThrow();
  });
});
