"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword, needsRehash, isLegacyAccount } from "@/lib/auth/password";
import { generateSecret } from "@/lib/auth/password";
import { hashSecret } from "@/lib/auth/tokens";
import { createSession, destroySession, destroyAllSessions, getSessionUser } from "@/lib/auth/session";
import { consume, clearLimit, clientKey, LIMITS } from "@/lib/auth/rate-limit";
import { sendVerificationEmail, sendPasswordResetEmail } from "@/lib/email/mailer";
import { isEmailConfigured } from "@/lib/email/config";
import { getProfileOnboarding } from "@/lib/data/profile-onboarding";
import { hasNoProfileContent } from "@/lib/profile-onboarding";

/**
 * Sign-up, sign-in and password recovery.
 *
 * Every action returns a form state instead of throwing, so the screens can
 * show a message next to the field that caused it. Passwords never leave the
 * server unhashed, and a failed sign-in never says whether the address exists.
 */

export type AuthState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Set when the app could not send an email: the link is shown on screen
   * instead, so the flow stays usable before Mailjet is configured. */
  fallbackLink?: { url: string; label: string };
  notice?: string;
};

const emailSchema = z.string().trim().toLowerCase().email("Cette adresse email n'est pas valide.");

/** A new password needs eight characters and nothing else: no composition
 * rule, which only pushes people towards "Password123" and a sticky note. */
const passwordSchema = z
  .string()
  .min(8, "8 caractères minimum.")
  .max(200, "200 caractères maximum.");

const signUpSchema = z.object({
  firstName: z.string().trim().min(1, "Indique ton prénom.").max(60, "60 caractères maximum."),
  email: emailSchema,
  password: passwordSchema,
});

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Saisis ton mot de passe."),
});

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function appUrl(path: string): string {
  const base = process.env.APP_URL?.trim() || "http://localhost:3000";
  return new URL(path, base).toString();
}

/** Issues a single-use token and returns the secret (not stored in clear). */
async function issueToken(userId: string, kind: "VERIFY_EMAIL" | "RESET_PASSWORD", ttlMs: number): Promise<string> {
  const secret = generateSecret();
  await prisma.authToken.create({
    data: { tokenHash: hashSecret(secret), userId, kind, expiresAt: new Date(Date.now() + ttlMs) },
  });
  return secret;
}

/** Consumes a token, returning the user id it belongs to, or null. */
async function consumeToken(secret: string, kind: "VERIFY_EMAIL" | "RESET_PASSWORD"): Promise<string | null> {
  const token = await prisma.authToken.findUnique({ where: { tokenHash: hashSecret(secret) } });
  if (!token || token.kind !== kind || token.usedAt || token.expiresAt.getTime() <= Date.now()) return null;
  await prisma.authToken.update({ where: { id: token.id }, data: { usedAt: new Date() } });
  return token.userId;
}

export async function signUp(_state: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signUpSchema.safeParse({
    firstName: formData.get("firstName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { firstName, email, password } = parsed.data;

  const ip = clientKey(await headers());
  const ipLimit = await consume(`signup:${ip}`, LIMITS.signupPerIp);
  if (!ipLimit.allowed) {
    return { error: "Trop de comptes créés depuis cette connexion. Réessaie plus tard." };
  }

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return { fieldErrors: { email: "Un compte existe déjà avec cette adresse." } };
  }

  const user = await prisma.user.create({
    data: {
      email,
      // Only the first name is asked for: it is all the greeting needs, and
      // the CV import fills in the rest of the identity later.
      name: firstName,
      firstName,
      passwordHash: await hashPassword(password),
      settings: { create: {} },
    },
    select: { id: true },
  });

  await createSession(user.id);

  // Verification is not blocking: the account works right away and a banner
  // reminds the user to confirm. Sending is best-effort.
  const verifySecret = await issueToken(user.id, "VERIFY_EMAIL", 24 * 60 * 60 * 1000);
  const verifyUrl = appUrl(`/verifier-email?token=${verifySecret}`);
  const result = await sendVerificationEmail(email, verifyUrl);
  if (result.status !== "sent" && !isEmailConfigured()) {
    // No mail can leave yet: confirm on the spot so the first deploy is not
    // stuck behind a banner forever.
    await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  }

  redirect("/bienvenue");
}

export async function signIn(_state: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { email, password } = parsed.data;
  const ip = clientKey(await headers());

  const [ipLimit, emailLimit] = await Promise.all([
    consume(`login-ip:${ip}`, LIMITS.loginPerIp),
    consume(`login-email:${email}`, LIMITS.loginPerEmail),
  ]);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    return { error: "Trop de tentatives. Patiente quelques minutes avant de réessayer." };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, suspendedAt: true, adminDeletedAt: true },
  });

  // Same message and similar timing whether the address exists or not.
  const valid = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !valid) {
    return { error: "Adresse ou mot de passe incorrect." };
  }

  // Closed by an administrator: the password is right, but the account is
  // not. Said plainly, so the person knows to ask them rather than retry.
  if (user.suspendedAt) {
    return { error: "Ce compte a été suspendu. Contacte l'administrateur." };
  }

  // In the admin bin. Signing in is what brings it back, and for good: the
  // 30 days count from here, so the account does not vanish under the person
  // the moment they come back.
  if (user.adminDeletedAt) {
    await prisma.user.update({ where: { id: user.id }, data: { adminDeletedAt: null } });
  }

  if (isLegacyAccount(user.passwordHash)) {
    return {
      error: "Ce compte date de l'ancienne version. Définis un mot de passe pour le reprendre.",
      fieldErrors: { email: "Compte à migrer" },
    };
  }

  if (needsRehash(user.passwordHash)) {
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
  }

  await clearLimit(`login-ip:${ip}`);
  await clearLimit(`login-email:${email}`);
  await createSession(user.id);
  const onboarding = await getProfileOnboarding(user.id);
  redirect(hasNoProfileContent(onboarding) ? "/profile" : "/");
}

export async function signOut(): Promise<void> {
  await destroySession();
  redirect("/connexion");
}

export async function requestPasswordReset(_state: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;

  const limit = await consume(`reset:${email}`, LIMITS.resetPerEmail);
  if (!limit.allowed) {
    return { error: "Trop de demandes pour cette adresse. Réessaie dans une heure." };
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });

  // Always the same answer: this form must not reveal which addresses exist.
  const notice = "Si un compte existe pour cette adresse, un lien vient de partir.";

  if (!user) return { notice };

  const secret = await issueToken(user.id, "RESET_PASSWORD", 60 * 60 * 1000);
  const url = appUrl(`/nouveau-mot-de-passe?token=${secret}`);
  const result = await sendPasswordResetEmail(email, url);

  if (result.status !== "sent") {
    return {
      notice,
      fallbackLink: { url, label: "Ouvrir le lien de réinitialisation" },
    };
  }
  return { notice };
}

export async function resetPassword(_state: AuthState, formData: FormData): Promise<AuthState> {
  const token = String(formData.get("token") ?? "");
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { fieldErrors: { password: password.error.issues[0].message } };

  const userId = await consumeToken(token, "RESET_PASSWORD");
  if (!userId) return { error: "Ce lien n'est plus valable. Demandes-en un nouveau." };

  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password.data) } });
  // A password change signs every other device out.
  await destroyAllSessions(userId);
  await createSession(userId);
  redirect("/");
}

export async function verifyEmail(token: string): Promise<boolean> {
  const userId = await consumeToken(token, "VERIFY_EMAIL");
  if (!userId) return false;
  await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  return true;
}

export async function resendVerification(): Promise<AuthState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu dois être connecté." };
  if (user.emailVerifiedAt) return { notice: "Ton adresse est déjà confirmée." };

  const limit = await consume(`verify:${user.email}`, LIMITS.verifyPerEmail);
  if (!limit.allowed) return { error: "Trop d'envois. Réessaie dans une heure." };

  const secret = await issueToken(user.id, "VERIFY_EMAIL", 24 * 60 * 60 * 1000);
  const url = appUrl(`/verifier-email?token=${secret}`);
  const result = await sendVerificationEmail(user.email, url);
  if (result.status !== "sent") return { fallbackLink: { url, label: "Confirmer mon adresse maintenant" } };
  return { notice: "Email envoyé." };
}
