import nodemailer, { type Transporter } from "nodemailer";
import { readEmailConfig } from "@/lib/email/config";
import { buildPasswordResetEmail, buildVerificationEmail } from "@/lib/email/templates";

/**
 * Sending mail.
 *
 * Modelled on the mailer already running in nuggetskit, which is the most
 * complete of the projects on this server:
 * - `EMAIL_DRIVER=console` prints the message instead of sending it;
 * - in development, `EMAIL_DEV_RECIPIENT` redirects every message to one
 *   mailbox, with the real recipient named in the body;
 * - reserved domains (example.com, .test...) are never delivered to;
 * - a send failure is logged and swallowed: it must never break the sign-up
 *   or the password reset that triggered it.
 *
 * Nothing here throws to its caller: the result says what happened.
 */

export type MailResult =
  | { status: "sent" }
  | { status: "console"; reason: "driver" | "not-configured" | "undeliverable" }
  | { status: "failed"; error: string };

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Set when a development redirect changed the actual recipient. */
  intendedTo?: string;
};

const RESERVED_DOMAINS = new Set(["example.com", "example.net", "example.org"]);
const RESERVED_SUFFIXES = [".local", ".test", ".invalid", ".localhost"];

/** Reserved domains (RFC 2606) never receive anything: no real mailbox is
 * behind them, and test accounts must not leak mail to strangers. */
export function isUndeliverable(email: string): boolean {
  const at = email.lastIndexOf("@");
  const domain = (at >= 0 ? email.slice(at + 1) : email).trim().toLowerCase();
  return RESERVED_DOMAINS.has(domain) || RESERVED_SUFFIXES.some((suffix) => domain.endsWith(suffix));
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;
  const config = readEmailConfig();
  transporter = nodemailer.createTransport({
    host: config.host ?? undefined,
    port: config.port,
    secure: config.secure,
    auth: config.user && config.pass ? { user: config.user, pass: config.pass } : undefined,
    // A slow relay must not hold a sign-up request open.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

/** Drops the cached connection, e.g. after a configuration change in tests. */
export function resetTransporter(): void {
  transporter = null;
}

function resolveRecipient(intended: string): { to: string; realRecipient: string | null } {
  const config = readEmailConfig();
  if (config.isProduction || !config.devRecipient) return { to: intended, realRecipient: null };
  if (config.devRecipient.toLowerCase() === intended.toLowerCase()) return { to: intended, realRecipient: null };
  return { to: config.devRecipient, realRecipient: intended };
}

function prefixSubject(subject: string): string {
  return readEmailConfig().isProduction ? subject : `[DEV] ${subject}`;
}

/**
 * Sends one message. Never throws: the caller's business action has already
 * happened and must not be undone by a mail server being down.
 */
export async function sendMail(mail: OutgoingMail): Promise<MailResult> {
  const config = readEmailConfig();
  const { to, realRecipient } = resolveRecipient(mail.to);
  const subject = prefixSubject(mail.subject);
  const intended = realRecipient ?? undefined;

  if (config.driver === "console") {
    // Outside production the body is printed so the link can be followed
    // without a mailbox. Never in production: it holds a one-time token.
    if (!config.isProduction) {
      console.log(
        `\n[email:console] -> ${to}${intended ? ` (redirigé depuis ${intended})` : ""}\n  sujet : ${subject}\n  texte : ${mail.text.split("\n").filter(Boolean).slice(-3).join(" | ")}\n`,
      );
    }
    return { status: "console", reason: config.host ? "driver" : "not-configured" };
  }

  if (isUndeliverable(to)) {
    console.log(`[email] destinataire réservé, envoi ignoré : ${to}`);
    return { status: "console", reason: "undeliverable" };
  }

  try {
    const info = await getTransporter().sendMail({
      from: config.from,
      to,
      subject,
      text: mail.text,
      html: mail.html,
    });
    if (!config.isProduction) {
      console.log(`[email] accepté par le serveur : ${String(info.response ?? "").split("\n")[0]}`);
    }
    return { status: "sent" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[email] échec de l'envoi à ${to} : ${message}`);
    return { status: "failed", error: message };
  }
}

/** Address verification. Returns whether the message actually left. */
export async function sendVerificationEmail(to: string, url: string): Promise<MailResult> {
  const { to: recipient, realRecipient } = resolveRecipient(to);
  const built = buildVerificationEmail(url, realRecipient);
  return sendMail({ to: recipient, subject: built.subject, text: built.text, html: built.html, intendedTo: realRecipient ?? undefined });
}

/** Password reset. Returns whether the message actually left. */
export async function sendPasswordResetEmail(to: string, url: string): Promise<MailResult> {
  const { to: recipient, realRecipient } = resolveRecipient(to);
  const built = buildPasswordResetEmail(url, realRecipient);
  return sendMail({ to: recipient, subject: built.subject, text: built.text, html: built.html, intendedTo: realRecipient ?? undefined });
}
