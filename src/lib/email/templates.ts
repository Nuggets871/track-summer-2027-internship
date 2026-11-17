import { escapeHtml } from "@/lib/email/escape";

/**
 * The two emails the app sends, built from one layout.
 *
 * A plain-text version always accompanies the HTML one (it keeps the message
 * out of spam filters), and when a message was redirected to a development
 * address, the real recipient is stated in the body so nobody mistakes who it
 * was meant for.
 */

export type BuiltEmail = { subject: string; text: string; html: string };

type Layout = {
  heading: string;
  intro: string;
  ctaLabel: string;
  url: string;
  outro: string;
  context: string;
  devNotice?: string;
};

const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const BRAND = "#3ca146";

function devNoticeFor(realRecipient: string | null | undefined): string | undefined {
  if (!realRecipient) return undefined;
  return `Email redirigé vers l'adresse de développement. Destinataire réel : ${realRecipient}`;
}

function textVersion(layout: Layout): string {
  return [
    ...(layout.devNotice ? [layout.devNotice, "", "----------------------------------------", ""] : []),
    layout.heading,
    "",
    layout.intro,
    "",
    `${layout.ctaLabel} :`,
    layout.url,
    "",
    layout.outro,
    "",
    "----------------------------------------",
    layout.context,
    "Email automatique envoyé par Stage Copilot. Merci de ne pas y répondre.",
  ].join("\n");
}

function htmlVersion(layout: Layout): string {
  const safeUrl = escapeHtml(layout.url);
  const banner = layout.devNotice
    ? `<tr><td style="padding:24px 32px 0">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px">
            <tr><td style="padding:12px 16px;font:400 13px/1.5 ${FONT};color:#7c2d12">
              <strong>Mode développement</strong><br />${escapeHtml(layout.devNotice)}
            </td></tr>
          </table>
        </td></tr>`
    : "";

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${escapeHtml(layout.heading)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f6f5f1">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f1;padding:32px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e6e4dd;border-radius:16px">
          <tr><td style="padding:24px 32px;border-bottom:1px solid #e6e4dd;font:700 15px/1.2 ${FONT};color:#1c1c1a">
            <span style="display:inline-block;width:10px;height:10px;border-radius:999px;background:${BRAND};margin-right:8px"></span>Stage Copilot
          </td></tr>
          ${banner}
          <tr><td style="padding:32px">
            <h1 style="margin:0 0 12px;font:700 20px/1.3 ${FONT};color:#1c1c1a">${escapeHtml(layout.heading)}</h1>
            <p style="margin:0 0 24px;font:400 15px/1.6 ${FONT};color:#52524c">${escapeHtml(layout.intro)}</p>
            <a href="${safeUrl}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font:600 15px/1 ${FONT}">${escapeHtml(layout.ctaLabel)}</a>
            <p style="margin:24px 0 0;font:400 13px/1.6 ${FONT};color:#7a7a72">
              Si le bouton ne fonctionne pas, copiez ce lien :<br />
              <a href="${safeUrl}" style="color:#1c1c1a;word-break:break-all">${safeUrl}</a>
            </p>
          </td></tr>
          <tr><td style="padding:0 32px 32px;font:400 13px/1.6 ${FONT};color:#7a7a72">${escapeHtml(layout.outro)}</td></tr>
          <tr><td style="padding:20px 32px;background:#faf9f6;border-top:1px solid #e6e4dd;font:400 12px/1.6 ${FONT};color:#9a9a92">
            ${escapeHtml(layout.context)}<br />
            Email automatique envoyé par Stage Copilot. Merci de ne pas y répondre.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

function build(layout: Layout): BuiltEmail {
  return { subject: layout.heading, text: textVersion(layout), html: htmlVersion(layout) };
}

export function buildVerificationEmail(url: string, realRecipient?: string | null): BuiltEmail {
  return build({
    heading: "Confirmez votre adresse",
    intro: "Un dernier pas pour sécuriser votre compte.",
    ctaLabel: "Confirmer mon adresse",
    url,
    outro: "Ce lien est valable 24 heures. Si vous n'êtes pas à l'origine de cette inscription, ignorez cet email.",
    context: "Vous recevez cet email parce qu'un compte a été créé avec cette adresse.",
    devNotice: devNoticeFor(realRecipient),
  });
}

export function buildPasswordResetEmail(url: string, realRecipient?: string | null): BuiltEmail {
  return build({
    heading: "Réinitialiser votre mot de passe",
    intro: "Choisissez un nouveau mot de passe pour retrouver votre recherche.",
    ctaLabel: "Choisir un nouveau mot de passe",
    url,
    outro: "Ce lien est valable une heure et ne peut servir qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
    context: "Vous recevez cet email parce qu'une réinitialisation a été demandée pour ce compte.",
    devNotice: devNoticeFor(realRecipient),
  });
}
