/**
 * On a first visit the layout and the page ask for the account's settings row
 * at the same time: both must get it, and only one row may exist.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installSessionMock, signInAs, signOutInTest } from "./session-harness";
import { resetTestDatabase } from "./test-database";

installSessionMock();
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

beforeAll(() => {
  resetTestDatabase();
});

afterEach(() => {
  signOutInTest();
});

async function newAccountWithoutSettings(email: string) {
  const { prisma } = await import("@/lib/prisma");
  const user = await prisma.user.create({ data: { email, passwordHash: "x", firstName: "Camille" } });
  await signInAs(user.id);
  return user;
}

describe("the settings row on a first visit", () => {
  it("is created once when several requests ask for it together", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { getSettings, getDocumentLanguage } = await import("@/lib/data/settings");
    const user = await newAccountWithoutSettings("premiere-visite@example.com");

    const results = await Promise.all([getSettings(), getSettings(), getDocumentLanguage(), getSettings(), getDocumentLanguage()]);

    expect(results).toHaveLength(5);
    expect(await prisma.setting.count({ where: { userId: user.id } })).toBe(1);
  });

  it("keeps the theme saved while the row is being created", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { getSettings } = await import("@/lib/data/settings");
    const { saveAccountTheme } = await import("@/lib/actions/theme");
    const user = await newAccountWithoutSettings("theme-premiere-visite@example.com");

    await Promise.all([getSettings(), saveAccountTheme({ palette: "violet", mode: "dark" }), getSettings()]);

    const row = await prisma.setting.findUniqueOrThrow({ where: { userId: user.id } });
    expect(row.iconPalette).toBe("violet");
    expect(row.theme).toBe("dark");
  });
});
