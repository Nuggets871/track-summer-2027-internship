/**
 * The short sign-up form: first name, email and password.
 *
 * The full name used to be asked for in one field, then again in two on the
 * profile. Only the first name is needed to greet the student; the CV import
 * fills in the rest. A new account goes to the welcome route, which leads to
 * a first ready application.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installSessionMock, signOutInTest } from "./session-harness";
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

afterEach(() => {
  signOutInTest();
});

function signUpForm(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) formData.set(name, value);
  return formData;
}

async function redirectTarget(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    const digest = (error as { digest?: string }).digest ?? "";
    return digest.split(";")[2] ?? null;
  }
}

describe("signUp", () => {
  it("creates the account with its first name and opens the welcome route", async () => {
    const { signUp } = await import("@/lib/auth/actions");
    const { prisma } = await import("@/lib/prisma");
    const form = signUpForm({ firstName: "  Camille ", email: "camille@example.com", password: "un mot de passe" });

    expect(await redirectTarget(() => signUp({}, form))).toBe("/bienvenue");

    const user = await prisma.user.findUniqueOrThrow({ where: { email: "camille@example.com" } });
    expect(user.firstName).toBe("Camille");
    expect(user.name).toBe("Camille");
    expect(user.lastName).toBeNull();
  });

  it("asks for a first name", async () => {
    const { signUp } = await import("@/lib/auth/actions");
    const state = await signUp({}, signUpForm({ firstName: "   ", email: "sans-prenom@example.com", password: "un mot de passe" }));
    expect(state.fieldErrors?.firstName).toBe("Indique ton prénom.");
  });

  it("keeps the eight-character password rule", async () => {
    const { signUp } = await import("@/lib/auth/actions");
    const state = await signUp({}, signUpForm({ firstName: "Camille", email: "court@example.com", password: "court" }));
    expect(state.fieldErrors?.password).toBe("8 caractères minimum.");
  });

  it("refuses an address that already has an account", async () => {
    const { signUp } = await import("@/lib/auth/actions");
    const form = signUpForm({ firstName: "Camille", email: "camille@example.com", password: "un autre mot de passe" });
    const state = await signUp({}, form);
    expect(state.fieldErrors?.email).toBe("Un compte existe déjà avec cette adresse.");
  });
});
