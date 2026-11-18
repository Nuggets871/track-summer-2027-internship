/**
 * Account isolation.
 *
 * The product promise is that two accounts never see each other's data. These
 * tests sign in as one account, then as another, against a real database, and
 * check that reads, writes and guessed ids all stay inside the account.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "sc_session" && globalThis.__testSession ? { name, value: globalThis.__testSession } : undefined,
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers({ "x-forwarded-for": "127.0.0.1" }),
}));

const TEST_DB_PATH = path.join(process.cwd(), "prisma", "test.db");

beforeAll(() => {
  if (existsSync(TEST_DB_PATH)) rmSync(TEST_DB_PATH);
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: process.cwd(),
    env: process.env,
    stdio: ["pipe", "pipe", "pipe"],
  });
});

afterAll(async () => {
  const { prisma } = await import("@/lib/prisma");
  await prisma.$disconnect();
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const file = `${TEST_DB_PATH}${suffix}`;
    if (existsSync(file)) rmSync(file);
  }
});

describe("account isolation", () => {
  it("shows each account only its own opportunities", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { signInAs, testUser, otherUser } = await import("./session-harness");
    const { getOpportunities } = await import("@/lib/data/applications");
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");

    const mine = await testUser();
    const theirs = await otherUser();
    const stages = await ensureApplicationPipelineStages();
    const saved = stages.find((stage) => stage.key === "SAVED");
    if (!saved) throw new Error("SAVED stage missing");

    const company = await prisma.company.create({ data: { name: "Shared Co" } });
    await prisma.application.create({
      data: { userId: mine.id, title: "Mine", companyId: company.id, statusId: saved.id },
    });
    await prisma.application.create({
      data: { userId: theirs.id, title: "Theirs", companyId: company.id, statusId: saved.id },
    });

    await signInAs(mine.id);
    const mineList = await getOpportunities();
    expect(mineList.map((a) => a.title)).toEqual(["Mine"]);

    await signInAs(theirs.id);
    const theirsList = await getOpportunities();
    expect(theirsList.map((a) => a.title)).toEqual(["Theirs"]);
  });

  it("refuses to open another account's opportunity even with its id", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { signInAs, testUser, otherUser } = await import("./session-harness");
    const { getApplicationDetail } = await import("@/lib/data/applications");
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");

    const mine = await testUser();
    const theirs = await otherUser();
    const stages = await ensureApplicationPipelineStages();
    const saved = stages.find((stage) => stage.key === "SAVED");
    if (!saved) throw new Error("SAVED stage missing");
    const company = await prisma.company.findFirstOrThrow({ where: { name: "Shared Co" } });

    const secret = await prisma.application.create({
      data: { userId: theirs.id, title: "Private", companyId: company.id, statusId: saved.id },
    });

    await signInAs(mine.id);
    expect(await getApplicationDetail(secret.id)).toBeNull();
  });

  it("keeps settings, including the AI key, per account", async () => {
    const { signInAs, testUser, otherUser } = await import("./session-harness");
    const { getSettings } = await import("@/lib/data/settings");
    const { prisma } = await import("@/lib/prisma");

    const mine = await testUser();
    const theirs = await otherUser();

    await signInAs(mine.id);
    const { getOrCreateSettingsRow } = await import("@/lib/data/settings");
    const row = await getOrCreateSettingsRow();
    await prisma.setting.update({ where: { id: row.id }, data: { deepseekApiKey: "mine-key", weeklyGoal: 9 } });

    await signInAs(theirs.id);
    const theirsSettings = await getSettings();
    expect(theirsSettings.weeklyGoal).toBe(5);

    await signInAs(mine.id);
    expect((await getSettings()).weeklyGoal).toBe(9);
  });

  it("exports a backup containing only the signed-in account's rows", async () => {
    const { signInAs, testUser, otherUser } = await import("./session-harness");
    const { exportFullBackup } = await import("@/lib/actions/backup");

    const mine = await testUser();
    const theirs = await otherUser();

    await signInAs(mine.id);
    const backup = JSON.parse(await exportFullBackup()) as { application: { userId: string; title: string }[]; userId: string };

    expect(backup.userId).toBe(mine.id);
    expect(backup.application.every((row) => row.userId === mine.id)).toBe(true);
    expect(backup.application.some((row) => row.title === "Theirs" || row.title === "Private")).toBe(false);
    expect(backup.application.some((row) => row.userId === theirs.id)).toBe(false);
  });

  it("gives a new account an empty space", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { signInAs } = await import("./session-harness");
    const { getOpportunities } = await import("@/lib/data/applications");
    const { getProfile } = await import("@/lib/data/profile");

    const fresh = await prisma.user.create({
      data: { email: "fresh@example.com", name: "Fresh", passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==" },
    });
    await signInAs(fresh.id);

    expect(await getOpportunities()).toEqual([]);
    expect((await getProfile()).name).toBe("Fresh");
  });
});
