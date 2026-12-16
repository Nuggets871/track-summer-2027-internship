/**
 * Sends one real message through the app's own mailer, to prove the whole
 * path works (config, templates, nodemailer, Mailjet).
 *
 * Run with `npx tsx scripts/mail-test.ts`. It refuses to send anywhere but the
 * single address below: no test mail is ever spread to other inboxes.
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env", quiet: true });

import { sendVerificationEmail } from "../src/lib/email/mailer";
import { readEmailConfig } from "../src/lib/email/config";

const ONLY_ALLOWED_RECIPIENT = "christopherbondier@gmail.com";

async function main() {
  const config = readEmailConfig();
  console.log(`driver=${config.driver} host=${config.host} port=${config.port} secure=${config.secure}`);
  console.log(`from=${config.from}`);
  console.log(`devRecipient=${config.devRecipient ?? "(aucun)"}`);

  if (config.driver !== "smtp") {
    console.error("SMTP non configuré : vérifiez SMTP_HOST / SMTP_USER / SMTP_PASS dans .env");
    process.exit(1);
  }

  // Redirecting to the same address would only add a banner; keep it simple.
  delete process.env.EMAIL_DEV_RECIPIENT;

  const result = await sendVerificationEmail(
    ONLY_ALLOWED_RECIPIENT,
    "https://track-internship.christopher-bondier.com/verifier-email?token=test-de-mise-en-service",
  );

  console.log("résultat :", JSON.stringify(result));
  process.exit(result.status === "sent" ? 0 : 1);
}

main();
