import { prisma } from "@/lib/prisma";
import { generateSecret } from "@/lib/auth/password";
import { hashSecret } from "@/lib/auth/tokens";
import { sendPasswordResetEmail } from "@/lib/email/mailer";
import { readEmailConfig } from "@/lib/email/config";

/**
 * Single-use links sent by email (password reset, address confirmation).
 *
 * The link is the proof that the person owns the mailbox. In production it
 * must therefore leave the server by email and nowhere else: never in the
 * answer to the browser, even when sending fails, or whoever typed the
 * address would get the key to the account. A failed send is logged on the
 * server (without the secret) and the page keeps its usual answer.
 *
 * Outside production, with no mailbox to read, the link may be handed over
 * on screen so the flows stay testable.
 *
 * Not a "use server" module on purpose: these helpers take a user id and must
 * never be callable from the browser.
 */

export type ScreenLink = { url: string; label: string };

/** Whether a secret link may be shown on screen. Only outside production. */
export function mayShowLinkOnScreen(): boolean {
  return !readEmailConfig().isProduction;
}

export function appUrl(path: string): string {
  const base = process.env.APP_URL?.trim() || "http://localhost:3000";
  return new URL(path, base).toString();
}

/** Issues a single-use token and returns the secret (only its hash is stored). */
export async function issueToken(userId: string, kind: "VERIFY_EMAIL" | "RESET_PASSWORD", ttlMs: number): Promise<string> {
  const secret = generateSecret();
  await prisma.authToken.create({
    data: { tokenHash: hashSecret(secret), userId, kind, expiresAt: new Date(Date.now() + ttlMs) },
  });
  return secret;
}

/** Logs a link that did not leave, without the secret it carries. */
export function logUnsentLink(purpose: string, status: string): void {
  console.error(`[auth] ${purpose} : le lien n'a pas été envoyé (${status}). Rien n'a été affiché à l'écran.`);
}

/**
 * Emails a password link to the account's own address. Returns a link to show
 * on screen only when sending failed and the instance is not in production.
 */
export async function sendPasswordLink(userId: string, email: string, label: string): Promise<ScreenLink | null> {
  const secret = await issueToken(userId, "RESET_PASSWORD", 60 * 60 * 1000);
  const url = appUrl(`/nouveau-mot-de-passe?token=${secret}`);
  const result = await sendPasswordResetEmail(email, url);
  if (result.status === "sent") return null;
  if (mayShowLinkOnScreen()) return { url, label };
  logUnsentLink("lien de mot de passe", result.status === "failed" ? "échec SMTP" : result.reason);
  return null;
}
