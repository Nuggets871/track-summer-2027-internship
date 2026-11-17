/**
 * Transactional email.
 *
 * Mailjet is the provider, configured entirely through environment variables
 * so no key ever reaches the database or the repository:
 *   MAILJET_API_KEY, MAILJET_SECRET_KEY, MAILJET_FROM_EMAIL, MAILJET_FROM_NAME
 *
 * When the keys are absent the app still works: sendEmail() reports that it
 * was not configured, and the caller shows the link on screen instead (see
 * src/lib/auth/actions.ts). That keeps local development and the first deploy
 * usable before the keys are in place.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type SendResult = { sent: true } | { sent: false; reason: "not-configured" | "failed"; detail?: string };

const MAILJET_ENDPOINT = "https://api.mailjet.com/v3.1/send";

type MailjetConfig = {
  apiKey: string;
  secretKey: string;
  fromEmail: string;
  fromName: string;
};

export function getMailjetConfig(): MailjetConfig | null {
  const apiKey = process.env.MAILJET_API_KEY?.trim();
  const secretKey = process.env.MAILJET_SECRET_KEY?.trim();
  const fromEmail = process.env.MAILJET_FROM_EMAIL?.trim();
  if (!apiKey || !secretKey || !fromEmail) return null;
  return {
    apiKey,
    secretKey,
    fromEmail,
    fromName: process.env.MAILJET_FROM_NAME?.trim() || "Stage Copilot",
  };
}

export function isEmailConfigured(): boolean {
  return getMailjetConfig() !== null;
}

export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const config = getMailjetConfig();
  if (!config) return { sent: false, reason: "not-configured" };

  const auth = Buffer.from(`${config.apiKey}:${config.secretKey}`).toString("base64");

  try {
    const response = await fetch(MAILJET_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        SandboxMode: false,
        Messages: [
          {
            From: { Email: config.fromEmail, Name: config.fromName },
            To: [{ Email: message.to }],
            Subject: message.subject,
            TextPart: message.text,
            HTMLPart: message.html,
          },
        ],
      }),
      // A slow provider must not hang a sign-up request.
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("[email] Mailjet rejected the message:", response.status, detail.slice(0, 500));
      return { sent: false, reason: "failed", detail: `HTTP ${response.status}` };
    }

    return { sent: true };
  } catch (error) {
    console.error("[email] Mailjet request failed:", error instanceof Error ? error.message : error);
    return { sent: false, reason: "failed", detail: "network" };
  }
}
