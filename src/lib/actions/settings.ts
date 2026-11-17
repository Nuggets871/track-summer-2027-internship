"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrCreateSettingsRow } from "@/lib/data/settings";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

const settingsSchema = z.object({
  searchPeriodStart: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  searchPeriodEnd: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  preferredCountries: z.array(z.string()).optional(),
  preferredSectors: z.array(z.string()).optional(),
  preferredCurrencies: z.array(z.string()).optional(),
  sourceOptions: z.array(z.string()).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  followUpRuleDays: z.coerce.number().int().min(1).optional(),
  staleOpportunityDays: z.coerce.number().int().min(1).optional(),
  deadlineWarningDays: z.coerce.number().int().min(0).optional(),
  weeklyGoal: z.coerce.number().int().min(1).max(50).optional(),
});

export async function updateSettings(raw: z.infer<typeof settingsSchema>) {
  const row = await getOrCreateSettingsRow();
  const data = settingsSchema.parse(raw);

  const { preferredCountries, preferredSectors, preferredCurrencies, sourceOptions, ...rest } = data;

  await prisma.setting.update({
    where: { id: row.id },
    data: {
      ...rest,
      ...(preferredCountries ? { preferredCountries: JSON.stringify(preferredCountries) } : {}),
      ...(preferredSectors ? { preferredSectors: JSON.stringify(preferredSectors) } : {}),
      ...(preferredCurrencies ? { preferredCurrencies: JSON.stringify(preferredCurrencies) } : {}),
      ...(sourceOptions ? { sourceOptions: JSON.stringify(sourceOptions) } : {}),
    },
  });

  revalidatePath("/", "layout");
  revalidatePath("/settings");
}
