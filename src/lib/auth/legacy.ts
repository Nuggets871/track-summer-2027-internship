"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isLegacyAccount } from "@/lib/auth/password";
import { consume, clientKey, LIMITS } from "@/lib/auth/rate-limit";
import { sendPasswordLink } from "@/lib/auth/emailed-links";
import type { AuthState } from "@/lib/auth/actions";

/**
 * First sign-in for accounts carried over from the single-user version.
 *
 * Those accounts have no password (they were protected by the proxy's Basic
 * Auth). Knowing the address is not enough to claim one: that would hand the
 * account to anyone who can guess it. The owner proves the mailbox instead,
 * with a single-use link sent to the account's address, and chooses the
 * password on the page that link opens. Once a real password exists, this
 * path is closed for good.
 */

const claimSchema = z.object({
  email: z.string().trim().toLowerCase().email("Cette adresse email n'est pas valide."),
});

export async function claimLegacyAccount(_state: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = claimSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { fieldErrors: { [String(issue.path[0] ?? "form")]: issue.message } };
  }
  const email = parsed.data.email;

  const ip = clientKey(await headers());
  const ipLimit = await consume(`claim:${ip}`, LIMITS.loginPerIp);
  if (!ipLimit.allowed) return { error: "Trop de tentatives. Patiente quelques minutes." };
  const emailLimit = await consume(`reset:${email}`, LIMITS.resetPerEmail);
  if (!emailLimit.allowed) return { error: "Trop de demandes pour cette adresse. Réessaie dans une heure." };

  // Always the same answer: this form must not reveal which addresses exist.
  const notice = "Si un ancien compte existe pour cette adresse, un lien vient de partir pour choisir ton mot de passe.";

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  if (!user || !isLegacyAccount(user.passwordHash)) return { notice };

  const fallbackLink = await sendPasswordLink(user.id, email, "Choisir mon mot de passe");
  return fallbackLink ? { notice, fallbackLink } : { notice };
}
