/**
 * The admin screen's guard and its effect on sign-in.
 *
 * isAdmin is the only door. These tests sign in as a normal account and as an
 * administrator against a real database and check that the data layer refuses
 * the first, and that suspending or binning an account really closes it.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "./test-database";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "sc_session" && globalThis.__testSession ? { name, value: globalThis.__testSession } : undefined,
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers({ "x-forwarded-for": "127.0.0.1" }),
}));

const notFoundError = Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw notFoundError;
  },
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${url};200;` });
  },
}));


beforeAll(() => {
  resetTestDatabase();
});

afterEach(async () => {
  const { prisma } = await import("@/lib/prisma");
  await prisma.user.deleteMany({ where: { email: { startsWith: "admin-test-" } } });
  globalThis.__testSession = undefined;
});

async function account(isAdmin: boolean, email: string) {
  const { prisma } = await import("@/lib/prisma");
  return prisma.user.create({ data: { email, passwordHash: "!legacy-account", name: "Test", isAdmin, settings: { create: {} } } });
}

describe("admin guard", () => {
  it("sends a signed-in non-admin to a 404, not to the page", async () => {
    const { signInAs } = await import("./session-harness");
    const { requireAdmin } = await import("@/lib/auth/dal");
    const user = await account(false, "admin-test-member@example.com");
    await signInAs(user.id);

    await expect(requireAdmin()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  });

  it("lets a signed-in admin in", async () => {
    const { signInAs } = await import("./session-harness");
    const { requireAdmin } = await import("@/lib/auth/dal");
    const admin = await account(true, "admin-test-admin@example.com");
    await signInAs(admin.id);

    await expect(requireAdmin()).resolves.toMatchObject({ id: admin.id });
  });

  it("refuses an action when the flag was taken away after the page loaded", async () => {
    const { signInAs } = await import("./session-harness");
    const { requireAdminForAction } = await import("@/lib/auth/dal");
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-test-demoted@example.com");
    await signInAs(admin.id);
    await prisma.user.update({ where: { id: admin.id }, data: { isAdmin: false } });

    await expect(requireAdminForAction()).rejects.toThrow(/administrateurs/);
  });
});

describe("session of a closed account", () => {
  it("is refused, and the session row deleted, for a suspended account", async () => {
    const { signInAs } = await import("./session-harness");
    const { getSessionUser } = await import("@/lib/auth/session");
    const { prisma } = await import("@/lib/prisma");
    const user = await account(false, "admin-test-suspended@example.com");
    await signInAs(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { suspendedAt: new Date() } });

    expect(await getSessionUser()).toBeNull();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it("is refused for an account in the admin bin", async () => {
    const { signInAs } = await import("./session-harness");
    const { getSessionUser } = await import("@/lib/auth/session");
    const { prisma } = await import("@/lib/prisma");
    const user = await account(false, "admin-test-binned@example.com");
    await signInAs(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { adminDeletedAt: new Date() } });

    expect(await getSessionUser()).toBeNull();
  });
});
