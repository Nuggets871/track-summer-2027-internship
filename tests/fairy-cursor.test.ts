/** The fairy cursor is a choice of each account: off by default, kept once
 * chosen, and never spilling onto another account. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { installSessionMock, signInAs } from "./session-harness";
import { resetTestDatabase } from "./test-database";

installSessionMock();
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

beforeAll(() => {
  resetTestDatabase();
});

afterAll(async () => {
  const { prisma } = await import("@/lib/prisma");
  await prisma.$disconnect();
});

describe("fairy cursor", () => {
  it("is off by default, saved per account, and can be turned off again", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { saveFairyCursor } = await import("@/lib/actions/theme");
    const { getCurrentTheme } = await import("@/lib/data/theme");
    const owner = await prisma.user.create({ data: { email: "fairy@example.com", passwordHash: "unused" } });
    const other = await prisma.user.create({ data: { email: "no-fairy@example.com", passwordHash: "unused" } });

    await signInAs(owner.id);
    expect((await getCurrentTheme()).fairyCursor).toBe(false);
    await saveFairyCursor(true);
    expect((await getCurrentTheme()).fairyCursor).toBe(true);

    await signInAs(other.id);
    expect((await getCurrentTheme()).fairyCursor).toBe(false);

    await signInAs(owner.id);
    await saveFairyCursor(false);
    expect((await getCurrentTheme()).fairyCursor).toBe(false);
  });
});
