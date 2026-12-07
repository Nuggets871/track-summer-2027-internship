"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserForAction } from "@/lib/auth/dal";
import { getOrCreateSettingsRow } from "@/lib/data/settings";

/** Paramètres > Documents: the language new letters and CVs start in. */
export async function saveDocumentLanguage(raw: string): Promise<void> {
  const language = z.enum(["FR", "EN"]).parse(raw);
  const { id: userId } = await requireUserForAction();
  await getOrCreateSettingsRow();
  await prisma.setting.update({ where: { userId }, data: { documentLanguage: language } });
  revalidatePath("/settings");
  revalidatePath("/opportunities", "layout");
}
