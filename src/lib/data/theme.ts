import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { DEFAULT_PALETTE, DEFAULT_MODE, resolvePalette, type ThemeMode } from "@/lib/theme";
import { DEFAULT_AMBIANCE, resolveAmbiance, type AmbianceId } from "@/lib/ambiance";

/**
 * The look of the account on the other side of this request: the palette and
 * the mode, read from its session cookie.
 *
 * The ambiance and the fairy cursor ride along: it decides whether the palette and the mode are
 * used at all (see src/lib/ambiance.ts).
 *
 * The layouts render the page around these, so the first frame already wears
 * the right colours, with no script to patch them and no flash. It does not
 * go through `requireUser` on purpose: the sign-in and onboarding screens
 * also need the look, and may render with no session at all. Anything that
 * cannot be resolved (no cookie, an expired session, a database hiccup) falls
 * back on the app's own rose and the operating system's mode, never throws.
 */
export type CurrentTheme = { palette: string; mode: ThemeMode; ambiance: AmbianceId; fairyCursor: boolean };

const FALLBACK: CurrentTheme = { palette: DEFAULT_PALETTE, mode: DEFAULT_MODE, ambiance: DEFAULT_AMBIANCE, fairyCursor: false };

export async function getCurrentTheme(): Promise<CurrentTheme> {
  try {
    const secret = (await cookies()).get("sc_session")?.value;
    if (!secret) return FALLBACK;

    const session = await prisma.session.findUnique({
      where: { tokenHash: createHash("sha256").update(secret).digest("hex") },
      select: {
        expiresAt: true,
        user: { select: { settings: { select: { iconPalette: true, theme: true, ambiance: true, fairyCursor: true } } } },
      },
    });
    if (!session || session.expiresAt < new Date()) return FALLBACK;

    const settings = session.user.settings;
    return {
      palette: resolvePalette(settings?.iconPalette ?? DEFAULT_PALETTE),
      mode: settings?.theme === "light" || settings?.theme === "dark" ? settings.theme : DEFAULT_MODE,
      ambiance: resolveAmbiance(settings?.ambiance),
      fairyCursor: settings?.fairyCursor ?? false,
    };
  } catch {
    return FALLBACK;
  }
}
