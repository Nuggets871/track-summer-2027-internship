/** What the profile page needs to know about the user's
 * profile: only the fields that prove it actually holds something, be it
 * filled in by hand or imported from a CV. Kept as a narrow type so the rule
 * can be tested without touching Prisma. */
export type ProfileOnboardingInput = {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  headline: string | null;
  summary: string | null;
  skills: string[];
  experiences: unknown[];
  educationHistory: unknown[];
  projects: unknown[];
  cvRawText: string | null;
};

/** Section of the profile page a step points at. */
export type ProfileSection = "cv" | "identity" | "story" | "experience" | "education" | "project" | "skills";

export type ProfileStep = {
  key: ProfileSection;
  label: string;
  hint: string;
  done: boolean;
};

const hasText = (value: string | null) => !!value && value.trim().length > 0;

export function hasCv(profile: Pick<ProfileOnboardingInput, "cvRawText">): boolean {
  return hasText(profile.cvRawText);
}

/** A freshly created profile holds nothing at all: no CV, no identity, no
 * experience. Individual fields can also be blank on an advanced profile, so
 * the steps below tell the user what is still missing one by one. */
export function isProfileEmpty(profile: ProfileOnboardingInput): boolean {
  return profileSteps(profile).every((step) => !step.done);
}

/** The account holds nothing to build on yet: no CV, title, summary,
 * experience, studies, project or skill. Name and email alone are not enough. */
export function hasNoProfileContent(profile: ProfileOnboardingInput): boolean {
  return (
    !hasText(profile.headline) &&
    !hasText(profile.summary) &&
    !hasCv(profile) &&
    profile.experiences.length === 0 &&
    profile.educationHistory.length === 0 &&
    profile.projects.length === 0 &&
    profile.skills.length === 0
  );
}

export function profileSteps(profile: ProfileOnboardingInput): ProfileStep[] {
  return [
    {
      key: "cv",
      label: "Importer ton CV",
      hint: "Le CV préremplit le profil, puis tu vérifies les champs.",
      done: hasCv(profile),
    },
    {
      key: "identity",
      label: "Ton identité",
      hint: "Prénom, nom et email pour signer tes candidatures.",
      done: hasText(profile.firstName) && hasText(profile.lastName) && hasText(profile.email),
    },
    {
      key: "story",
      label: "Ton titre et ta présentation",
      hint: "Qui tu es, en une phrase, pour le Match Score et les lettres.",
      done: hasText(profile.headline) || hasText(profile.summary),
    },
    {
      key: "experience",
      label: "Tes expériences",
      hint: "Stages, jobs, alternance : ce qui parle aux recruteurs.",
      done: profile.experiences.length > 0,
    },
    {
      key: "education",
      label: "Ta formation",
      hint: "Ton diplôme ou cursus en cours, et l'école.",
      done: profile.educationHistory.length > 0,
    },
    {
      key: "project",
      label: "Un projet ou une compétence clé",
      hint: "Au moins un projet, ou quelques compétences techniques.",
      done: profile.projects.length > 0 || profile.skills.length > 0,
    },
  ];
}

/** The form is saved as a whole, so it starts with nothing: an account whose
 * name was typed alone shows "0/6" like a new one. */
export function profileProgress(profile: ProfileOnboardingInput): { done: number; total: number; missing: ProfileStep[] } {
  const steps = profileSteps(profile);
  const missing = steps.filter((step) => !step.done);
  return { done: steps.length - missing.length, total: steps.length, missing };
}
