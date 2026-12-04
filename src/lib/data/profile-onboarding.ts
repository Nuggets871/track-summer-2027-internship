import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import type { ProfileOnboardingInput } from "@/lib/profile-onboarding";

/**
 * The part of the signed-in account the "your profile is still empty" modal
 * reasons about. Kept next to the other profile reads so the fields keep
 * matching the User row.
 */
export async function getProfileOnboarding(userId: string): Promise<ProfileOnboardingInput> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      firstName: true,
      lastName: true,
      email: true,
      headline: true,
      summary: true,
      skills: true,
      experiences: true,
      educationHistory: true,
      projects: true,
      cvRawText: true,
    },
  });

  return {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    headline: user.headline,
    summary: user.summary,
    skills: safeJsonParse<string[]>(user.skills, []),
    experiences: safeJsonParse<unknown[]>(user.experiences, []),
    educationHistory: safeJsonParse<unknown[]>(user.educationHistory, []),
    projects: safeJsonParse<unknown[]>(user.projects, []),
    cvRawText: user.cvRawText,
  };
}
