"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserForAction } from "@/lib/auth/dal";
import { normalizeSkillList } from "@/lib/skill-normalization";

/**
 * "Plus tard" on the whole journey: the account lands on the usual home page
 * from now on, and the folder card there is hidden too. Nothing else changes,
 * so every step stays reachable from the screens it belongs to.
 */
export async function dismissOnboarding(): Promise<void> {
  const { id: userId } = await requireUserForAction();
  await prisma.user.update({ where: { id: userId }, data: { onboardingDismissedAt: new Date() } });
  revalidatePath("/", "layout");
  redirect("/");
}

const quickProfileSchema = z.object({
  headline: z.string().trim().min(1, "Dis ce que tu cherches.").max(120),
  fieldOfStudy: z.string().trim().max(120).default(""),
  skills: z.array(z.string().trim().max(60)).max(30),
});

/**
 * "Je n'ai pas de CV": the one sentence the student completes instead. It
 * gives the score and the documents what they cannot do without, a title and
 * a few skills, and the profile can be filled in properly later.
 */
export async function saveQuickProfile(raw: z.input<typeof quickProfileSchema>): Promise<{ error?: string }> {
  const parsed = quickProfileSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const skills = normalizeSkillList(parsed.data.skills.filter(Boolean));
  if (skills.length === 0) return { error: "Ajoute au moins une compétence." };

  const { id: userId } = await requireUserForAction();
  await prisma.user.update({
    where: { id: userId },
    data: {
      headline: parsed.data.headline,
      ...(parsed.data.fieldOfStudy ? { fieldOfStudy: parsed.data.fieldOfStudy } : {}),
      skills: JSON.stringify(skills),
    },
  });
  revalidatePath("/", "layout");
  return {};
}
