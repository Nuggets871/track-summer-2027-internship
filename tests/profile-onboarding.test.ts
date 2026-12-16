import { describe, expect, it } from "vitest";
import {
  hasCv,
  hasNoProfileContent,
  isProfileEmpty,
  profileProgress,
  profileSteps,
  type ProfileOnboardingInput,
} from "@/lib/profile-onboarding";

const empty: ProfileOnboardingInput = {
  firstName: null,
  lastName: null,
  email: null,
  headline: null,
  summary: null,
  skills: [],
  experiences: [],
  educationHistory: [],
  projects: [],
  cvRawText: null,
};

const profileFull: ProfileOnboardingInput = {
  ...empty,
  firstName: "Christopher",
  lastName: "Bondier",
  email: "christopher@example.com",
  headline: "Développeur full-stack",
  skills: ["TypeScript"],
  experiences: [{ title: "Alternant développeur" }],
  educationHistory: [{ institution: "IUT Lyon 1" }],
  projects: [{ name: "Stage Copilot" }],
  cvRawText: "Christopher Bondier…",
};

describe("isProfileEmpty", () => {
  it("flags a freshly created profile", () => {
    expect(isProfileEmpty(empty)).toBe(true);
  });

  it("treats blank strings as empty", () => {
    expect(isProfileEmpty({ ...empty, firstName: "  ", summary: "\n", cvRawText: " " })).toBe(true);
  });

  it("stops flagging once a CV is imported", () => {
    expect(isProfileEmpty({ ...empty, cvRawText: "Christopher Bondier…" })).toBe(false);
  });

  it("stops flagging as soon as one part of the profile exists", () => {
    expect(isProfileEmpty(profileFull)).toBe(false);
    expect(isProfileEmpty({ ...empty, cvRawText: "Christopher Bondier…" })).toBe(false);
  });

  it("keeps flagging a name typed alone, with nothing else to show", () => {
    expect(isProfileEmpty({ ...empty, firstName: "Christopher" })).toBe(true);
  });
});

describe("hasCv", () => {
  it("needs text the AI can actually read", () => {
    expect(hasCv({ cvRawText: "texte" })).toBe(true);
    expect(hasCv({ cvRawText: "   " })).toBe(false);
    expect(hasCv({ cvRawText: null })).toBe(false);
  });
});

describe("profileSteps", () => {
  it("marks every step as missing on an empty profile", () => {
    expect(profileSteps(empty).every((step) => !step.done)).toBe(true);
  });

  it("marks identity as done only when name and email are all there", () => {
    const identityDone = (p: ProfileOnboardingInput) => profileSteps(p).find((s) => s.key === "identity")!.done;
    expect(identityDone({ ...empty, firstName: "A", lastName: "B" })).toBe(false);
    expect(identityDone({ ...empty, firstName: "A", lastName: "B", email: "a@b.c" })).toBe(true);
  });

  it("accepts either a project or a skill", () => {
    const projectDone = (p: ProfileOnboardingInput) => profileSteps(p).find((s) => s.key === "project")!.done;
    expect(projectDone({ ...empty, projects: [{ name: "Stage Copilot" }] })).toBe(true);
    expect(projectDone({ ...empty, skills: ["Prisma"] })).toBe(true);
    expect(projectDone(empty)).toBe(false);
  });
});

describe("hasNoProfileContent", () => {
  it("is true for an account that says nothing about the person", () => {
    expect(hasNoProfileContent(empty)).toBe(true);
  });

  it("does not count the sign-in email: the account always has one", () => {
    expect(hasNoProfileContent({ ...empty, email: "camille@example.com" })).toBe(true);
  });

  it("does not count a name either: a bare name builds no score and no letter", () => {
    expect(hasNoProfileContent({ ...empty, firstName: "Camille", lastName: "Rey", email: "c@example.com" })).toBe(true);
  });

  it("stops on a CV, a headline, a study or any imported content", () => {
    expect(hasNoProfileContent({ ...empty, cvRawText: "Camille Rey…" })).toBe(false);
    expect(hasNoProfileContent({ ...empty, headline: "Étudiante en M1" })).toBe(false);
    expect(hasNoProfileContent({ ...empty, summary: "Je cherche un stage." })).toBe(false);
    expect(hasNoProfileContent({ ...empty, skills: ["Python"] })).toBe(false);
    expect(hasNoProfileContent({ ...empty, experiences: [{ title: "Stagiaire" }] })).toBe(false);
    expect(hasNoProfileContent({ ...empty, educationHistory: [{ institution: "IUT Lyon 1" }] })).toBe(false);
    expect(hasNoProfileContent({ ...empty, projects: [{ name: "Stage Copilot" }] })).toBe(false);
  });
});

describe("profileProgress", () => {
  it("counts an account whose name was typed alone as having nothing", () => {
    expect(profileProgress({ ...empty, firstName: "Camille", email: "c@example.com" })).toMatchObject({ done: 0, total: 6 });
  });

  it("lists only the sections still missing", () => {
    const { done, total, missing } = profileProgress(profileFull);
    expect(done).toBe(total - missing.length);
    expect(missing.map((step) => step.key)).not.toContain("identity");
  });
});
