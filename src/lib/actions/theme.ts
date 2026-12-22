"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { withSettingsRowRace } from "@/lib/data/settings";
import { resolveMode, resolvePalette, type ThemeMode } from "@/lib/theme";
import { resolveAmbiance } from "@/lib/ambiance";

/**
 * The look of the signed-in account: its palette and its mode.
 *
 * Both live in `Setting`, one row per account, beside the tab icon colour.
 * The app used to keep the palette in the browser's localStorage; the account
 * is the better place: the server renders the page already dressed, so a
 * reload shows the right colour in the first frame. A new browser, or another
 * device, finds the same look.
 */
export type AccountTheme = { palette: string; mode: ThemeMode };

/**
 * Saves both choices at once for the signed-in account. The screen has
 * already changed when the person clicks; this is what makes the next page
 * load arrive with the right colours.
 */
export async function saveAccountTheme(next: AccountTheme): Promise<{ ok: boolean }> {
  const { id: userId } = await requireUser();
  const palette = resolvePalette(next.palette);
  const mode = resolveMode(next.mode);

  // The row is created with the account, but an older database may have an
  // account without one: upsert covers both, the same way getSettings does.
  await withSettingsRowRace(() =>
    prisma.setting.upsert({
      where: { userId },
      update: { iconPalette: palette, theme: mode },
      create: { userId, iconPalette: palette, theme: mode },
    }),
  );

  // The layout renders the colour before the page does; the icon route reads
  // the palette on its own request.
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Saves the ambiance of the signed-in account. Like the palette, the screen
 * has already changed; the layout reads it back on the next render, which is
 * also what brings in the trunks and the home scene of a forest ambiance.
 */
export async function saveAmbiance(next: string): Promise<{ ok: boolean }> {
  const { id: userId } = await requireUser();
  const ambiance = resolveAmbiance(next);

  await withSettingsRowRace(() =>
    prisma.setting.upsert({
      where: { userId },
      update: { ambiance },
      create: { userId, ambiance },
    }),
  );

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Turns the fairy cursor on or off for the signed-in account. The page has
 * already switched; this keeps it on the next load and on other devices. */
export async function saveFairyCursor(enabled: boolean): Promise<{ ok: boolean }> {
  const { id: userId } = await requireUser();
  const fairyCursor = enabled === true;

  await withSettingsRowRace(() =>
    prisma.setting.upsert({
      where: { userId },
      update: { fairyCursor },
      create: { userId, fairyCursor },
    }),
  );

  revalidatePath("/", "layout");
  return { ok: true };
}
