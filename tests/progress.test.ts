/**
 * Progress rules, against a real database.
 *
 * The point of these tests is that points cannot be farmed: a keyed award
 * happens once, and the streak follows the calendar rather than the number of
 * actions.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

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

async function freshUser(email: string) {
  const { prisma } = await import("@/lib/prisma");
  return prisma.user.create({
    data: { email, name: "Progress", passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==" },
  });
}

describe("awarding progress", () => {
  it("adds the action's points and records the day", async () => {
    const { awardXp } = await import("@/lib/progress/award");
    const user = await freshUser("progress-1@example.com");

    const result = await awardXp(user.id, "APPLIED", { day: "2026-03-02" });
    expect(result.amount).toBe(20);
    expect(result.xp).toBe(20);
    expect(result.streak).toBe(1);
    expect(result.firstToday).toBe(true);

    const { prisma } = await import("@/lib/prisma");
    const activity = await prisma.dailyActivity.findUniqueOrThrow({ where: { userId_day: { userId: user.id, day: "2026-03-02" } } });
    expect(activity.xp).toBe(20);
    expect(activity.actions).toBe(1);
  });

  it("never awards the same key twice", async () => {
    const { awardXp, applicationKey } = await import("@/lib/progress/award");
    const user = await freshUser("progress-2@example.com");
    const key = applicationKey("APPLIED", "app-1");

    await awardXp(user.id, "APPLIED", { key, day: "2026-03-02" });
    const second = await awardXp(user.id, "APPLIED", { key, day: "2026-03-02" });

    expect(second.amount).toBe(0);
    expect(second.xp).toBe(20);
  });

  it("extends the streak on consecutive days and restarts after a gap", async () => {
    const { awardXp } = await import("@/lib/progress/award");
    const user = await freshUser("progress-3@example.com");

    expect((await awardXp(user.id, "OFFER_ADDED", { day: "2026-03-02" })).streak).toBe(1);
    expect((await awardXp(user.id, "OFFER_ADDED", { day: "2026-03-03" })).streak).toBe(2);
    expect((await awardXp(user.id, "OFFER_ADDED", { day: "2026-03-04" })).streak).toBe(3);
    // Same day again: no change to the streak.
    const sameDay = await awardXp(user.id, "OFFER_ADDED", { day: "2026-03-04" });
    expect(sameDay.streak).toBe(3);
    expect(sameDay.firstToday).toBe(false);
    // A gap restarts it.
    expect((await awardXp(user.id, "OFFER_ADDED", { day: "2026-03-09" })).streak).toBe(1);

    const { prisma } = await import("@/lib/prisma");
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.longestStreak).toBe(3);
  });

  it("awards the first-piste badge once, from real data", async () => {
    const { awardXp } = await import("@/lib/progress/award");
    const { prisma } = await import("@/lib/prisma");
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");
    const user = await freshUser("progress-4@example.com");

    // Badges are checked against the account's real rows, not against the XP
    // event alone: a badge must mean something happened.
    const stages = await ensureApplicationPipelineStages();
    const saved = stages.find((stage) => stage.key === "SAVED");
    if (!saved) throw new Error("SAVED stage missing");
    const company = await prisma.company.create({ data: { name: "Badge Co" } });
    await prisma.application.create({
      data: { userId: user.id, title: "Badge intern", companyId: company.id, statusId: saved.id },
    });

    const first = await awardXp(user.id, "OFFER_ADDED", { day: "2026-03-02" });
    expect(first.newBadges).toContain("first-offer");

    const second = await awardXp(user.id, "OFFER_ADDED", { day: "2026-03-02" });
    expect(second.newBadges).not.toContain("first-offer");
    expect(await prisma.badgeAward.count({ where: { userId: user.id, badgeKey: "first-offer" } })).toBe(1);
  });
});

describe("levels", () => {
  it("maps XP to a level and a progress ratio", async () => {
    const { levelFor } = await import("@/lib/progress/definitions");

    expect(levelFor(0).level.level).toBe(1);
    expect(levelFor(49).level.level).toBe(1);
    expect(levelFor(50).level.level).toBe(2);
    expect(levelFor(150).level.level).toBe(3);
    expect(levelFor(150).intoLevel).toBe(0);
    expect(levelFor(250).ratio).toBeCloseTo(0.5);

    const top = levelFor(99999);
    expect(top.next).toBeNull();
    expect(top.ratio).toBe(1);
  });
});
