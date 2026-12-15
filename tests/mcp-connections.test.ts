import { prisma } from "@/lib/prisma";

/**
 * Personal MCP connections: each account makes its own keys in the settings.
 * These tests check that a key opens its own account and nothing else, that a
 * revoked key or a suspended account opens nothing, and that the server
 * presents the person to the assistant without a contact detail.
 */
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "./test-database";

beforeAll(() => {
  resetTestDatabase();
  delete process.env.MCP_AUTH_TOKEN;
  delete process.env.MCP_URL_TOKEN;
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createUser(email: string, data: Record<string, unknown> = {}) {
  return prisma.user.create({
    data: { email, name: email, passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==", ...data },
  });
}

async function connect(userId: string, name: string) {
  const { hashMcpKey, newMcpKey } = await import("@/lib/mcp/connections");
  const key = newMcpKey();
  const connection = await prisma.mcpConnection.create({ data: { userId, name, tokenHash: hashMcpKey(key), tokenHint: key.slice(-4) } });
  return { key, connection };
}

function initialize(url: string, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } },
    }),
  });
}

/** The JSON-RPC result, whether the handler answered in JSON or in SSE. */
async function rpcResult(response: Response) {
  const text = await response.text();
  const json = text.trim().startsWith("{") ? text : (text.split("\n").find((line) => line.startsWith("data:"))?.slice(5) ?? "{}");
  return JSON.parse(json).result;
}

describe("MCP connection keys", () => {
  it("makes keys that are recognised by shape and stored by hash only", async () => {
    const { hashMcpKey, looksLikeMcpKey, newMcpKey } = await import("@/lib/mcp/connections");
    const key = newMcpKey();
    expect(looksLikeMcpKey(key)).toBe(true);
    expect(newMcpKey()).not.toBe(key);
    expect(hashMcpKey(key)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashMcpKey(key)).not.toContain(key);
    expect(looksLikeMcpKey("secret")).toBe(false);
    expect(looksLikeMcpKey(null)).toBe(false);
  });

  it("resolves a key to its own account and notes its use", async () => {
    const { resolveMcpConnection } = await import("@/lib/mcp/connections");
    const owner = await createUser("owner@example.com");
    await createUser("other@example.com");
    const { key, connection } = await connect(owner.id, "Claude");

    const resolved = await resolveMcpConnection(key);
    expect(resolved?.account.email).toBe("owner@example.com");
    expect(resolved?.connection.name).toBe("Claude");
    const stored = await prisma.mcpConnection.findUniqueOrThrow({ where: { id: connection.id } });
    expect(stored.lastUsedAt).not.toBeNull();
  });

  it("opens nothing once revoked or once the account is suspended", async () => {
    const { resolveMcpConnection } = await import("@/lib/mcp/connections");
    const user = await createUser("revoked@example.com");
    const revoked = await connect(user.id, "ChatGPT");
    await prisma.mcpConnection.delete({ where: { id: revoked.connection.id } });
    expect(await resolveMcpConnection(revoked.key)).toBeNull();

    const suspended = await createUser("suspended@example.com", { suspendedAt: new Date() });
    const { key } = await connect(suspended.id, "ChatGPT");
    expect(await resolveMcpConnection(key)).toBeNull();
  });
});

describe("MCP endpoint with a personal key", () => {
  it("refuses a request without a valid key", async () => {
    const { POST } = await import("@/app/mcp/route");
    expect((await POST(initialize("http://localhost/mcp"))).status).toBe(401);
    expect((await POST(initialize("http://localhost/mcp?key=stc_wrong"))).status).toBe(401);
  });

  it("presents the key's owner to the assistant, without contact details", async () => {
    const { POST } = await import("@/app/mcp/route");
    const user = await createUser("camille@example.com", {
      firstName: "Camille",
      lastName: "Martin",
      phone: "06 12 34 56 78",
      fieldOfStudy: "Génie industriel",
      skills: JSON.stringify(["Lean", "SolidWorks"]),
    });
    const { key } = await connect(user.id, "ChatGPT perso");

    for (const request of [
      initialize(`http://localhost/mcp?key=${key}`),
      initialize("http://localhost/mcp", { authorization: `Bearer ${key}` }),
    ]) {
      const response = await POST(request);
      expect(response.status).toBe(200);
      const { instructions } = await rpcResult(response);
      expect(instructions).toContain("Camille");
      expect(instructions).toContain("Génie industriel");
      expect(instructions).toContain("SolidWorks");
      expect(instructions).not.toContain("camille@example.com");
      expect(instructions).not.toContain("06 12 34 56 78");
      expect(instructions).not.toContain("Martin");
    }
  });

  it("names the connection on the leads and in the activity log", async () => {
    const { runAsUser } = await import("@/lib/auth/request-user");
    const { addInternships } = await import("@/lib/internships");
    const user = await createUser("leads@example.com");
    const { connection } = await connect(user.id, "Claude maison");

    await runAsUser({ id: user.id, email: user.email, mcpConnection: { id: connection.id, name: connection.name } }, () =>
      addInternships([{ company: "Acme", title: "Stage méthodes", url: "https://acme.example/jobs/1" }]),
    );
    const lead = await prisma.lead.findFirstOrThrow({ where: { userId: user.id } });
    expect(lead.source).toBe("Claude maison");
    const logged = await prisma.mcpActivity.findFirstOrThrow({ where: { userId: user.id } });
    expect(logged.connectionName).toBe("Claude maison");
  });
});
