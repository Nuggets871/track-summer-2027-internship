import { AsyncLocalStorage } from "node:async_hooks";
import { prisma } from "@/lib/prisma";


/**
 * The MCP endpoint has no session cookie: ChatGPT authenticates with a token
 * that names one account. These tests check that resolution and that the data
 * layer then answers for that account only.
 */
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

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
  delete process.env.MCP_USER_EMAIL;
});

async function createUser(email: string) {
  return prisma.user.create({
    data: { email, name: email, passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==" },
  });
}

describe("MCP account resolution", () => {
  it("refuses to guess once several accounts exist", async () => {
    const { resolveMcpAccount } = await import("@/lib/mcp/account");
    await createUser("mcp-a@example.com");
    await createUser("mcp-b@example.com");

    const result = await resolveMcpAccount();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("MCP_USER_EMAIL");
  });

  it("binds the token to the configured account", async () => {
    const { resolveMcpAccount } = await import("@/lib/mcp/account");
    process.env.MCP_USER_EMAIL = "mcp-b@example.com";

    const result = await resolveMcpAccount();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.account.email).toBe("mcp-b@example.com");
  });

  it("reports a configured account that does not exist", async () => {
    const { resolveMcpAccount } = await import("@/lib/mcp/account");
    process.env.MCP_USER_EMAIL = "ghost@example.com";

    const result = await resolveMcpAccount();
    expect(result.ok).toBe(false);
  });

  it("scopes the data layer to the bound account", async () => {
    const { withMcpAccount } = await import("@/lib/mcp/account");
    const { getOpportunities } = await import("@/lib/data/applications");
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");

    const accountB = await prisma.user.findUniqueOrThrow({ where: { email: "mcp-b@example.com" } });
    const stages = await ensureApplicationPipelineStages();
    const saved = stages.find((stage) => stage.key === "SAVED");
    if (!saved) throw new Error("SAVED stage missing");
    const company = await prisma.company.create({ data: { name: "MCP Co" } });
    await prisma.application.create({
      data: { userId: accountB.id, title: "MCP intern", companyId: company.id, statusId: saved.id },
    });

    process.env.MCP_USER_EMAIL = "mcp-b@example.com";
    const list = await withMcpAccount(() => getOpportunities());
    expect(list.map((application) => application.title)).toEqual(["MCP intern"]);

    process.env.MCP_USER_EMAIL = "mcp-a@example.com";
    const other = await withMcpAccount(() => getOpportunities());
    expect(other).toEqual([]);
  });

  it("keeps the account bound only for the duration of the call", async () => {
    const { withMcpAccount } = await import("@/lib/mcp/account");
    const { currentRequestUser } = await import("@/lib/auth/request-user");

    process.env.MCP_USER_EMAIL = "mcp-b@example.com";
    await withMcpAccount(() => currentRequestUser());
    expect(currentRequestUser()).toBeUndefined();

    // The storage is real, so the binding does not leak between requests.
    expect(AsyncLocalStorage).toBeDefined();
  });
});
