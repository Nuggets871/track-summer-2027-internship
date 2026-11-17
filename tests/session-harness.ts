import { vi } from "vitest";

/**
 * Test harness for the session.
 *
 * The data layer resolves the current user from the session cookie (see
 * src/lib/auth/session.ts). Under Vitest there is no request, so this module
 * stands in for next/headers: signInAs() creates a real session row and points
 * the fake cookie at it, so every requireUser() call in the code under test
 * resolves to that user through the same hash lookup production uses.
 *
 * Import this before any module that reaches the data layer, and call
 * installSessionMock() at the top of the test file (next to vi.mock).
 */

declare global {
  // eslint-disable-next-line no-var
  var __testSession: string | undefined;
}

export function installSessionMock() {
  vi.mock("next/headers", () => ({
    cookies: async () => ({
      get: (name: string) =>
        name === "sc_session" && globalThis.__testSession ? { name, value: globalThis.__testSession } : undefined,
      set: () => {},
      delete: () => {},
    }),
    headers: async () => new Headers({ "x-forwarded-for": "127.0.0.1" }),
  }));
}

/** Points the fake cookie at a session for this user, creating one if needed. */
export async function signInAs(userId: string): Promise<void> {
  const { prisma } = await import("@/lib/prisma");
  const { generateSecret } = await import("@/lib/auth/password");
  const { hashSecret } = await import("@/lib/auth/tokens");

  const secret = generateSecret();
  await prisma.session.create({
    data: {
      tokenHash: hashSecret(secret),
      userId,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  globalThis.__testSession = secret;
}

export function signOutInTest(): void {
  globalThis.__testSession = undefined;
}

/**
 * A ready-to-use account in the test database. Created once and reused, so a
 * test can sign in as it and work with real data.
 */
export async function testUser(): Promise<{ id: string; email: string }> {
  const { prisma } = await import("@/lib/prisma");
  const email = "test-user@example.com";
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "Test User", passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==" },
    select: { id: true, email: true },
  });
  return user;
}

/** Creates a second, fully separate account. */
export async function otherUser(): Promise<{ id: string; email: string }> {
  const { prisma } = await import("@/lib/prisma");
  const email = "other-user@example.com";
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "Other User", passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==" },
    select: { id: true, email: true },
  });
  return user;
}
