/**
 * What the admin screen's buttons do.
 *
 * Runs against the real test database, the way the screen does: an
 * administrator is signed in through a real session row, calls the server
 * actions, and the tests read back the account rows and the journal.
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
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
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
  await prisma.user.deleteMany({ where: { email: { startsWith: "admin-act-" } } });
  globalThis.__testSession = undefined;
});

async function account(isAdmin: boolean, email: string) {
  const { prisma } = await import("@/lib/prisma");
  return prisma.user.create({ data: { email, passwordHash: "!legacy-account", name: "Test", isAdmin, settings: { create: {} } } });
}

async function signIn(userId: string) {
  const { signInAs } = await import("./session-harness");
  await signInAs(userId);
}

describe("admin actions", () => {
  it("suspends an account: sessions are closed and it cannot sign in", async () => {
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-act-admin@example.com");
    const target = await account(false, "admin-act-target@example.com");
    const { signInAs } = await import("./session-harness");
    await signInAs(target.id);

    await signIn(admin.id);
    const { suspendAccount } = await import("@/lib/actions/admin");
    const result = await suspendAccount(target.id);

    expect(result.ok).toBe(true);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: target.id }, select: { suspendedAt: true } });
    expect(row.suspendedAt).not.toBeNull();
    expect(await prisma.session.count({ where: { userId: target.id } })).toBe(0);
    expect(await prisma.adminAction.count({ where: { targetUserId: target.id, action: "SUSPEND" } })).toBe(1);
  });

  it("refuses to let an administrator suspend or bin themselves", async () => {
    const admin = await account(true, "admin-act-self@example.com");
    await signIn(admin.id);
    const { binAccount, suspendAccount, closeAccountSessions } = await import("@/lib/actions/admin");

    await expect(suspendAccount(admin.id)).rejects.toThrow(/administrateurs/);
    await expect(binAccount(admin.id)).rejects.toThrow(/administrateurs/);
    await expect(closeAccountSessions(admin.id)).rejects.toThrow(/administrateurs/);
  });

  it("moves an account to the bin, restores it, and only erases it once the delay is over", async () => {
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-act-bin-admin@example.com");
    const target = await account(false, "admin-act-bin@example.com");
    await signIn(admin.id);
    const { binAccount, purgeBinAccount, restoreAccount } = await import("@/lib/actions/admin");

    expect((await binAccount(target.id)).ok).toBe(true);
    expect(await purgeBinAccount(target.id)).toMatchObject({ ok: false });
    expect((await restoreAccount(target.id)).ok).toBe(true);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).adminDeletedAt).toBeNull();

    // Backdated past the 30 days: now the erasure is allowed and takes the
    // account with it, keeping the journal entry behind.
    await prisma.user.update({ where: { id: target.id }, data: { adminDeletedAt: new Date(Date.now() - 31 * 86400000) } });
    expect((await purgeBinAccount(target.id)).ok).toBe(true);
    expect(await prisma.user.count({ where: { id: target.id } })).toBe(0);
    const journal = await prisma.adminAction.findFirst({ where: { targetEmail: target.email, action: "PURGE" } });
    expect(journal).not.toBeNull();
    expect(journal?.targetUserId).toBeNull();
  });

  it("gives and takes the administrator flag, and refuses it on a binned account", async () => {
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-act-flag@example.com");
    const target = await account(false, "admin-act-flag-target@example.com");
    await signIn(admin.id);
    const { setAdminFlag, binAccount } = await import("@/lib/actions/admin");

    expect((await setAdminFlag({ userId: target.id, isAdmin: true })).ok).toBe(true);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).isAdmin).toBe(true);

    await binAccount(target.id);
    expect(await setAdminFlag({ userId: target.id, isAdmin: false })).toMatchObject({ ok: false });
  });

  it("corrects a name and an address, refusing an address already taken", async () => {
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-act-rename@example.com");
    const target = await account(false, "admin-act-rename-target@example.com");
    const other = await account(false, "admin-act-taken@example.com");
    await signIn(admin.id);
    const { updateAccountIdentity } = await import("@/lib/actions/admin");

    expect(await updateAccountIdentity({ userId: target.id, name: "", email: other.email })).toMatchObject({ ok: false });
    expect((await updateAccountIdentity({ userId: target.id, name: "Claire D.", email: "admin-act-renamed@example.com" })).ok).toBe(true);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(row.name).toBe("Claire D.");
    expect(row.email).toBe("admin-act-renamed@example.com");
    // The journal keeps the old address, so a correction stays traceable.
    const entry = await prisma.adminAction.findFirstOrThrow({ where: { targetUserId: target.id, action: "RENAME" } });
    expect(entry.detail).toContain("admin-act-rename-target@example.com");
  });

  it("verifies an address once, and says so", async () => {
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-act-verify@example.com");
    const target = await account(false, "admin-act-verify-target@example.com");
    await signIn(admin.id);
    const { verifyAccountEmail } = await import("@/lib/actions/admin");

    expect((await verifyAccountEmail(target.id)).ok).toBe(true);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).emailVerifiedAt).not.toBeNull();
    expect(await verifyAccountEmail(target.id)).toMatchObject({ ok: false });
  });

  it("closes every session of an account without closing the account", async () => {
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-act-sessions@example.com");
    const target = await account(false, "admin-act-sessions-target@example.com");
    const { signInAs } = await import("./session-harness");
    await signInAs(target.id);
    await signIn(admin.id);
    const { closeAccountSessions } = await import("@/lib/actions/admin");

    expect((await closeAccountSessions(target.id)).ok).toBe(true);
    expect(await prisma.session.count({ where: { userId: target.id } })).toBe(0);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: target.id }, select: { suspendedAt: true, adminDeletedAt: true } });
    expect(row).toEqual({ suspendedAt: null, adminDeletedAt: null });
  });

  it("sets a temporary password that works, without writing it in the journal", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { verifyPassword } = await import("@/lib/auth/password");
    const admin = await account(true, "admin-act-password@example.com");
    const target = await account(false, "admin-act-password-target@example.com");
    await signIn(admin.id);
    const { resetAccountPassword } = await import("@/lib/actions/admin");

    expect(await resetAccountPassword({ userId: target.id, password: "court" })).toMatchObject({ ok: false });
    expect((await resetAccountPassword({ userId: target.id, password: "temporaire-2027" })).ok).toBe(true);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: target.id }, select: { passwordHash: true } });
    expect(await verifyPassword("temporaire-2027", row.passwordHash)).toBe(true);
    const entry = await prisma.adminAction.findFirstOrThrow({ where: { targetUserId: target.id, action: "PASSWORD_RESET" } });
    expect(`${entry.detail ?? ""}`).not.toContain("temporaire-2027");
  });
  it("never leaves an erasure without its journal entry", async () => {
    // The row is written after the account is gone: pointing at the id would
    // fail the foreign key, and the erasure would be untraceable.
    const { prisma } = await import("@/lib/prisma");
    const admin = await account(true, "admin-act-trace@example.com");
    const target = await account(false, "admin-act-trace-target@example.com");
    await signIn(admin.id);
    const { binAccount, purgeBinAccount } = await import("@/lib/actions/admin");
    await binAccount(target.id);
    await prisma.user.update({ where: { id: target.id }, data: { adminDeletedAt: new Date(Date.now() - 31 * 86400000) } });

    expect((await purgeBinAccount(target.id)).ok).toBe(true);
    expect(await prisma.user.count({ where: { id: target.id } })).toBe(0);
    expect(await prisma.adminAction.count({ where: { targetEmail: target.email, action: "PURGE" } })).toBe(1);
  });
});

describe("admin journal", () => {
  it("names every action in words rather than by its code", async () => {
    const { ADMIN_ACTION_LABELS, actionDetail } = await import("@/lib/data/admin");
    expect(ADMIN_ACTION_LABELS.PROMOTE).toBe("Promu administrateur");
    expect(ADMIN_ACTION_LABELS.PASSWORD_RESET).toBeDefined();
    expect(actionDetail("RENAME", "ancienne@x.fr -> nouvelle@x.fr")).toBe("Ancienne adresse : ancienne@x.fr → nouvelle@x.fr");
    expect(actionDetail("BIN", "Compte dans la corbeille pour 30 jours")).toBe("Compte dans la corbeille pour 30 jours");
    expect(actionDetail("BIN", null)).toBeNull();
  });
});
