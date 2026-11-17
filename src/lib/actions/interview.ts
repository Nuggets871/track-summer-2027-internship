"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";

const checklistSchema = z
  .array(z.object({ id: z.string().min(1), label: z.string().trim().min(1).max(200), done: z.boolean() }))
  .max(100);

export async function saveInterviewChecklist(applicationId: string, items: unknown) {
  const parsed = checklistSchema.parse(items);
  const { id: userId } = await requireUser();
  await prisma.application.updateMany({
    where: { id: applicationId, userId },
    data: { interviewChecklist: JSON.stringify(parsed) },
  });
  revalidatePath(`/opportunities/${applicationId}`);
  return parsed;
}
