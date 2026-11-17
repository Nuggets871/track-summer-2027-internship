import { sendEmail, type SendResult } from "@/lib/email/mailer";

/**
 * The two emails the app sends. Kept in one place so the wording and the
 * layout stay consistent, and so both are easy to preview in tests.
 */

function layout(title: string, body: string, cta: { label: string; url: string }): string {
  return `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:24px;background:#f4f4f2;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#1c1c1a;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px;">
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;">${title}</h1>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4a4a46;">${body}</p>
      <a href="${cta.url}" style="display:inline-block;background:#1c1c1a;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px;">${cta.label}</a>
      <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#8a8a84;">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br>${cta.url}</p>
    </div>
  </body>
</html>`;
}

export async function sendVerificationEmail(to: string, url: string): Promise<SendResult> {
  return sendEmail({
    to,
    subject: "Confirmez votre adresse",
    text: `Confirmez votre adresse pour sécuriser votre compte : ${url}`,
    html: layout(
      "Confirmez votre adresse",
      "Un dernier pas pour sécuriser votre compte. Ce lien est valable 24 heures.",
      { label: "Confirmer mon adresse", url },
    ),
  });
}

export async function sendPasswordResetEmail(to: string, url: string): Promise<SendResult> {
  return sendEmail({
    to,
    subject: "Réinitialiser votre mot de passe",
    text: `Choisissez un nouveau mot de passe : ${url}`,
    html: layout(
      "Réinitialiser votre mot de passe",
      "Ce lien est valable une heure et ne peut servir qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
      { label: "Choisir un nouveau mot de passe", url },
    ),
  });
}
