"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, isLegacyAccount } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { consume, clientKey, LIMITS } from "@/lib/auth/rate-limit";
import type { AuthState } from "@/lib/auth/actions";

/**
 * First sign-in for accounts carried over from the single-user version.
 *
 * Those accounts have no password (they were protected by the proxy's Basic
 * Auth). This lets the owner set one, once, and only while the account is
 * still unclaimed. Once a real password exists this path is closed for good.
 */

const claimSchema = z.object({
  email: z.string().trim().toLowerCase().email("Cette adresse email n'est pas valide."),
  password: z
    .string()
    .min(8, "8 caractères minimum.")
    .max(200, "200 caractères maximum.")
    .regex(/[a-zA-Z]/, "Au moins une lettre.")
    .regex(/[0-9]/, "Au moins un chiffre."),
});

export async function claimLegacyAccount(_state: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = claimSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { fieldErrors: { [String(issue.path[0] ?? "form")]: issue.message } };
  }

  const ip = clientKey(await headers());
  const limit = await consume(`claim:${ip}`, LIMITS.loginPerIp);
  if (!limit.allowed) return { error: "Trop de tentatives. Patientez quelques minutes." };

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, passwordHash: true },
  });

  if (!user || !isLegacyAccount(user.passwordHash)) {
    return { error: "Aucun compte à reprendre avec cette adresse." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.password) },
  });

  await createSession(user.id);
  redirect("/");
}
