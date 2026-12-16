/**
 * A secret link (password reset, account claim, address confirmation) proves
 * that the person owns the mailbox. In production it must leave the server by
 * email only: never in the answer to the browser, whatever happens to the
 * send. Otherwise typing someone's address would be enough to take the account.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installSessionMock, signInAs, signOutInTest } from "./session-harness";
import { resetTestDatabase } from "./test-database";

installSessionMock();
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${url};307;` });
  },
}));

beforeAll(() => {
  resetTestDatabase();
});

afterEach(async () => {
  signOutInTest();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  const { resetTransporter } = await import("@/lib/email/mailer");
  resetTransporter();
});

function form(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) formData.set(name, value);
  return formData;
}

async function createUser(email: string, passwordHash = "scrypt$placeholder") {
  const { prisma } = await import("@/lib/prisma");
  return prisma.user.create({ data: { email, passwordHash, settings: { create: {} } }, select: { id: true } });
}

/** Production, with a relay that refuses every connection: each send fails. */
function productionWithBrokenMail() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("EMAIL_DRIVER", "smtp");
  vi.stubEnv("SMTP_HOST", "127.0.0.1");
  vi.stubEnv("SMTP_PORT", "1");
  vi.stubEnv("SMTP_FROM", "Stage Copilot <no-reply@stage-copilot.invalid>");
  vi.stubEnv("EMAIL_DEV_RECIPIENT", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
}

describe("password reset", () => {
  it("never returns the link in production when the email fails", async () => {
    productionWithBrokenMail();
    await createUser("owner-broken-mail@stage-copilot.fr");
    const { requestPasswordReset } = await import("@/lib/auth/actions");

    const state = await requestPasswordReset({}, form({ email: "owner-broken-mail@stage-copilot.fr" }));

    expect(state.fallbackLink).toBeUndefined();
    expect(state.notice).toBe("Si un compte existe pour cette adresse, un lien vient de partir.");
    expect(JSON.stringify(state)).not.toContain("token=");
  });

  it("never returns the link in production for an address the mailer will not send to", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("EMAIL_DRIVER", "console");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await createUser("singleton@legacy.local");
    const { requestPasswordReset } = await import("@/lib/auth/actions");

    const state = await requestPasswordReset({}, form({ email: "singleton@legacy.local" }));

    expect(state.fallbackLink).toBeUndefined();
    expect(JSON.stringify(state)).not.toContain("token=");
  });

  it("gives the same answer whether or not the account exists", async () => {
    productionWithBrokenMail();
    await createUser("exists@stage-copilot.fr");
    const { requestPasswordReset } = await import("@/lib/auth/actions");

    const known = await requestPasswordReset({}, form({ email: "exists@stage-copilot.fr" }));
    const unknown = await requestPasswordReset({}, form({ email: "nobody@stage-copilot.fr" }));

    expect(known).toEqual(unknown);
  });

  it("still hands the link over on screen outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_DRIVER", "console");
    vi.spyOn(console, "log").mockImplementation(() => {});
    await createUser("dev-reset@stage-copilot.fr");
    const { requestPasswordReset } = await import("@/lib/auth/actions");

    const state = await requestPasswordReset({}, form({ email: "dev-reset@stage-copilot.fr" }));

    expect(state.fallbackLink?.url).toContain("/nouveau-mot-de-passe?token=");
  });
});

describe("claiming an account from the single-user version", () => {
  it("does not set a password from the address alone, and keeps the link off the page", async () => {
    productionWithBrokenMail();
    const { prisma } = await import("@/lib/prisma");
    const { id } = await createUser("legacy-owner@stage-copilot.fr", "!legacy-account");
    const { claimLegacyAccount } = await import("@/lib/auth/legacy");

    const state = await claimLegacyAccount({}, form({ email: "legacy-owner@stage-copilot.fr", password: "pris par un inconnu" }));

    expect(state.fallbackLink).toBeUndefined();
    expect(JSON.stringify(state)).not.toContain("token=");
    const user = await prisma.user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true } });
    expect(user.passwordHash).toBe("!legacy-account");
  });

  it("emails a password link to the account's own address", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("EMAIL_DRIVER", "smtp");
    vi.stubEnv("SMTP_HOST", "smtp.stage-copilot.invalid");
    vi.stubEnv("EMAIL_DEV_RECIPIENT", "");
    const mailer = await import("@/lib/email/mailer");
    const send = vi.spyOn(mailer, "sendPasswordResetEmail").mockResolvedValue({ status: "sent" });
    await createUser("legacy-mailbox@stage-copilot.fr", "!legacy-account");
    const { claimLegacyAccount } = await import("@/lib/auth/legacy");

    const state = await claimLegacyAccount({}, form({ email: "legacy-mailbox@stage-copilot.fr" }));

    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toBe("legacy-mailbox@stage-copilot.fr");
    expect(send.mock.calls[0][1]).toContain("/nouveau-mot-de-passe?token=");
    expect(state.notice).toMatch(/un lien vient de partir/);
  });
});

describe("address confirmation", () => {
  it("never returns the link in production when the email fails", async () => {
    productionWithBrokenMail();
    const { id } = await createUser("unconfirmed@stage-copilot.fr");
    await signInAs(id);
    const { resendVerification } = await import("@/lib/auth/actions");

    const state = await resendVerification();

    expect(state.fallbackLink).toBeUndefined();
    expect(JSON.stringify(state)).not.toContain("token=");
    expect(state.error).toBeDefined();
  });
});
