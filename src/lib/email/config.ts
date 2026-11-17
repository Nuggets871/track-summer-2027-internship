/**
 * Email configuration, read from the environment only.
 *
 * The keys live in the project's .env (never in the code, never in git, never
 * in a commit). The names follow the other projects on this server:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
 *   EMAIL_DRIVER      console | smtp (default: smtp when SMTP is configured)
 *   EMAIL_DEV_RECIPIENT  in development, every message goes to this address
 *
 * Port 587 is blocked outbound on the dev VPS: use 2525 there, 587 in
 * production. STARTTLS is negotiated on both.
 */

export type EmailDriver = "console" | "smtp";

export type EmailConfig = {
  driver: EmailDriver;
  host: string | null;
  port: number;
  secure: boolean;
  user: string | null;
  pass: string | null;
  /** `"Stage Copilot <adresse@validée>"`, as Mailjet requires a verified sender. */
  from: string;
  /** Development only: every message is redirected here. */
  devRecipient: string | null;
  isProduction: boolean;
};

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function readEmailConfig(): EmailConfig {
  const host = clean(process.env.SMTP_HOST);
  const user = clean(process.env.SMTP_USER);
  const pass = clean(process.env.SMTP_PASS);
  const port = Number(process.env.SMTP_PORT ?? 587);
  const isProduction = process.env.NODE_ENV === "production";

  const requested = clean(process.env.EMAIL_DRIVER) as EmailDriver | null;
  // Without credentials there is nothing to connect to: fall back to console
  // rather than failing every sign-up.
  const driver: EmailDriver = requested === "console" || !host || !user || !pass ? "console" : "smtp";

  return {
    driver,
    host,
    port: Number.isFinite(port) ? port : 587,
    // 465 is implicit TLS; 587 and 2525 use STARTTLS.
    secure: port === 465,
    user,
    pass,
    from: clean(process.env.SMTP_FROM) ?? "Stage Copilot <noreply@localhost>",
    devRecipient: isProduction ? null : clean(process.env.EMAIL_DEV_RECIPIENT),
    isProduction,
  };
}

/** True when messages are actually handed to a mail server. */
export function isEmailConfigured(): boolean {
  return readEmailConfig().driver === "smtp";
}
