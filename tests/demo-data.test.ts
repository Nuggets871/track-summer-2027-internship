/**
 * Clearing the demo data: a development aid that only ever reaches the demo
 * rows of the signed-in account, keeps a demo company someone still uses,
 * and is refused outright in production.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "./test-database";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sc_session" && globalThis.__testSession ? { name, value: globalThis.__testSession } : undefined),
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers({ "x-forwarded-for": "127.0.0.1" }),
}));

beforeAll(() => {
  resetTestDatabase();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  const { prisma } = await import("@/lib/prisma");
  await prisma.$disconnect();
});

describe("demo data", () => {
  it("clears only the account's demo rows and keeps a demo company still in use", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { signInAs, testUser, otherUser } = await import("./session-harness");
    const { clearDemoData } = await import("@/lib/actions/backup");
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");
    const [stage] = await ensureApplicationPipelineStages();
    const mine = await testUser();
    const theirs = await otherUser();

    const sharedDemo = await prisma.company.create({ data: { name: "Doctolib", isDemo: true } });
    const unusedDemo = await prisma.company.create({ data: { name: "Exemple SA", isDemo: true } });
    const myDemo = await prisma.application.create({ data: { userId: mine.id, companyId: unusedDemo.id, title: "Démo", statusId: stage.id, isDemo: true } });
    const theirDemo = await prisma.application.create({ data: { userId: theirs.id, companyId: unusedDemo.id, title: "Démo", statusId: stage.id, isDemo: true } });
    const theirReal = await prisma.application.create({ data: { userId: theirs.id, companyId: sharedDemo.id, title: "Vraie candidature", statusId: stage.id } });

    await signInAs(mine.id);
    await clearDemoData();

    expect(await prisma.application.findUnique({ where: { id: myDemo.id } })).toBeNull();
    expect(await prisma.application.findUnique({ where: { id: theirDemo.id } })).not.toBeNull();
    expect(await prisma.application.findUnique({ where: { id: theirReal.id } })).not.toBeNull();
    expect(await prisma.company.findUnique({ where: { id: sharedDemo.id } })).not.toBeNull();
    // Still used by the other account's demo application.
    expect(await prisma.company.findUnique({ where: { id: unusedDemo.id } })).not.toBeNull();
  });

  it("refuses to run in production", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { signInAs, testUser } = await import("./session-harness");
    const { clearDemoData } = await import("@/lib/actions/backup");
    const { demoDataAllowed } = await import("@/lib/demo-data");
    const mine = await testUser();
    await signInAs(mine.id);
    const before = await prisma.application.count();

    vi.stubEnv("NODE_ENV", "production");
    expect(demoDataAllowed()).toBe(false);
    await expect(clearDemoData()).rejects.toThrow(/développement/);
    vi.unstubAllEnvs();

    expect(await prisma.application.count()).toBe(before);
  });
});
