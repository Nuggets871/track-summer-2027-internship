import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import { DEFAULT_CURRENCIES, DEFAULT_SOURCES } from "@/lib/constants";
import { requireUser } from "@/lib/auth/dal";

/**
 * Per-user settings. One row per account, created with the account, so a
 * brand-new user always has defaults without a special case.
 */

export type AppSettings = {
  id: string;
  searchPeriodStart: Date | null;
  searchPeriodEnd: Date | null;
  preferredCountries: string[];
  preferredSectors: string[];
  preferredCurrencies: string[];
  sourceOptions: string[];
  theme: "light" | "dark" | "system";
  /** Palette id the tab icon follows, or null for the app's own rose. */
  iconPalette: string | null;
  followUpRuleDays: number;
  staleOpportunityDays: number;
  deadlineWarningDays: number;
  weeklyGoal: number;
};

export async function getOrCreateSettingsRow() {
  const { id: userId } = await requireUser();
  return prisma.setting.upsert({
    where: { userId },
    update: {},
    create: {
      userId,
      sourceOptions: JSON.stringify(DEFAULT_SOURCES),
      preferredCurrencies: JSON.stringify(DEFAULT_CURRENCIES),
      preferredCountries: JSON.stringify([]),
      preferredSectors: JSON.stringify([]),
    },
  });
}

export async function getSettings(): Promise<AppSettings> {
  const row = await getOrCreateSettingsRow();
  return {
    id: row.id,
    searchPeriodStart: row.searchPeriodStart,
    searchPeriodEnd: row.searchPeriodEnd,
    preferredCountries: safeJsonParse(row.preferredCountries, [] as string[]),
    preferredSectors: safeJsonParse(row.preferredSectors, [] as string[]),
    preferredCurrencies: safeJsonParse(row.preferredCurrencies, DEFAULT_CURRENCIES),
    sourceOptions: safeJsonParse(row.sourceOptions, DEFAULT_SOURCES),
    theme: (row.theme as AppSettings["theme"]) ?? "system",
    iconPalette: row.iconPalette ?? null,
    followUpRuleDays: row.followUpRuleDays,
    staleOpportunityDays: row.staleOpportunityDays,
    deadlineWarningDays: row.deadlineWarningDays,
    weeklyGoal: row.weeklyGoal,
  };
}

export type DocumentLanguage = "FR" | "EN";

/** The language a new letter or CV starts in for the signed-in account. */
export async function getDocumentLanguage(): Promise<DocumentLanguage> {
  const row = await getOrCreateSettingsRow();
  return row.documentLanguage === "EN" ? "EN" : "FR";
}
