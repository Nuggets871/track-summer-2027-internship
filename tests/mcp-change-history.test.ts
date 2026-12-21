import { prisma } from "@/lib/prisma";

/**
 * The history of assistant changes: every write through the MCP tools leaves
 * the columns it changed, before and after, and the owner can undo them, never
 * over later work unless forced, and never on another account.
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
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createUser(email: string, data: Record<string, unknown> = {}) {
  return prisma.user.create({ data: { email, name: email, passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==", ...data } });
}

async function connect(userId: string, name: string) {
  return prisma.mcpConnection.create({ data: { userId, name, access: "FULL", tokenHash: `hash-${userId}-${name}`, tokenHint: "abcd" } });
}

async function createApplication(userId: string, title: string) {
  const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");
  const stages = await ensureApplicationPipelineStages();
  const company = await prisma.company.create({ data: { name: `${title} Co` } });
  return prisma.application.create({
    data: { userId, title, companyId: company.id, statusId: stages[0].id, applicationType: "ADVERTISED" },
  });
}

async function asAssistant<T>(user: { id: string; email: string }, connection: { id: string; name: string }, callback: () => Promise<T>) {
  const { runAsUser } = await import("@/lib/auth/request-user");
  return runAsUser({ id: user.id, email: user.email, mcpConnection: { id: connection.id, name: connection.name, access: "FULL" } }, callback);
}

/** The owner in the browser. */
async function asOwner<T>(user: { id: string; email: string }, callback: () => Promise<T>) {
  const { runAsUser } = await import("@/lib/auth/request-user");
  return runAsUser({ id: user.id, email: user.email }, callback);
}

describe("MCP change history", () => {
  it("records only the changed columns and undoes them", async () => {
    const tools = await import("@/lib/mcp/full-access-tools");
    const { undoMcpChanges } = await import("@/lib/actions/mcp-history");
    const user = await createUser("history@example.com");
    const connection = await connect(user.id, "Claude");
    const application = await createApplication(user.id, "Stage data");
    await prisma.application.update({ where: { id: application.id }, data: { source: "LinkedIn", nextAction: "Relancer" } });

    await asAssistant(user, connection, () => tools.updateApplicationTool(application.id, { source: "Site entreprise", deadline: "2027-02-01" }));

    const [change] = await prisma.mcpChange.findMany({ where: { userId: user.id } });
    expect(change.connectionName).toBe("Claude");
    expect(change.label).toBe("Stage data Co · Stage data");
    expect(JSON.parse(change.fields).sort()).toEqual(["deadline", "source"]);
    expect(JSON.parse(change.before!)).toEqual({ source: "LinkedIn", deadline: null });

    const result = await asOwner(user, () => undoMcpChanges([change.id]));
    expect(result).toEqual({ undone: 1, conflicts: [], errors: [] });
    const restored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(restored.source).toBe("LinkedIn");
    expect(restored.deadline).toBeNull();
    expect(restored.nextAction).toBe("Relancer");
    expect((await prisma.mcpChange.findUniqueOrThrow({ where: { id: change.id } })).revertedAt).not.toBeNull();
    const timeline = await prisma.activity.findMany({ where: { applicationId: application.id } });
    expect(timeline.some((entry) => entry.summary.startsWith("Modification de Claude annulée"))).toBe(true);
  });

  it("refuses to undo over a later edit unless forced", async () => {
    const tools = await import("@/lib/mcp/full-access-tools");
    const { undoMcpChanges } = await import("@/lib/actions/mcp-history");
    const user = await createUser("conflict@example.com", { headline: "Avant" });
    const connection = await connect(user.id, "Claude");

    await asAssistant(user, connection, () => tools.updateCandidateProfileTool({ headline: "Par Claude" }));
    await prisma.user.update({ where: { id: user.id }, data: { headline: "Par moi" } });
    const change = await prisma.mcpChange.findFirstOrThrow({ where: { userId: user.id } });
    expect(change.label).toBe("Profil");

    const refused = await asOwner(user, () => undoMcpChanges([change.id]));
    expect(refused.undone).toBe(0);
    expect(refused.conflicts[0]).toMatch(/modifié depuis/);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).headline).toBe("Par moi");

    const forced = await asOwner(user, () => undoMcpChanges([change.id], true));
    expect(forced.undone).toBe(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).headline).toBe("Avant");
  });

  it("undoes a whole session newest first: a converted lead comes back and its application goes to the bin", async () => {
    const { convertLeadTool } = await import("@/lib/mcp/application-tools");
    const { undoMcpChanges } = await import("@/lib/actions/mcp-history");
    const user = await createUser("session@example.com");
    const connection = await connect(user.id, "ChatGPT");
    const lead = await prisma.lead.create({ data: { userId: user.id, company: "Acme", role: "Stage produit", url: "https://acme.example/job" } });

    const { applicationId } = await asAssistant(user, connection, () => convertLeadTool(lead.id));
    const changes = await prisma.mcpChange.findMany({ where: { userId: user.id } });
    expect(changes.map((change) => change.model).sort()).toEqual(["application", "lead"]);
    expect(changes.find((change) => change.model === "application")!.before).toBeNull();

    const result = await asOwner(user, () => undoMcpChanges(changes.map((change) => change.id)));
    expect(result.undone).toBe(2);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("NEW");
    expect((await prisma.application.findUniqueOrThrow({ where: { id: applicationId } })).deletedAt).not.toBeNull();
  });

  it("brings back a document the assistant deleted", async () => {
    const tools = await import("@/lib/mcp/full-access-tools");
    const { undoMcpChanges } = await import("@/lib/actions/mcp-history");
    const user = await createUser("document@example.com");
    const connection = await connect(user.id, "Claude");
    const application = await createApplication(user.id, "Stage doc");
    const document = await prisma.document.create({ data: { userId: user.id, name: "Relevé", category: "TRANSCRIPT", filePath: "relevé.pdf", applicationId: application.id } });

    await asAssistant(user, connection, () => tools.deleteDocumentTool(document.id));
    expect(await prisma.document.findUnique({ where: { id: document.id } })).toBeNull();
    const change = await prisma.mcpChange.findFirstOrThrow({ where: { userId: user.id } });
    expect(change.after).toBeNull();

    await asOwner(user, () => undoMcpChanges([change.id]));
    const restored = await prisma.document.findUniqueOrThrow({ where: { id: document.id } });
    expect(restored).toMatchObject({ userId: user.id, name: "Relevé", filePath: "relevé.pdf", applicationId: application.id });
  });

  it("keeps the AI key out of the history", async () => {
    const tools = await import("@/lib/mcp/full-access-tools");
    const user = await createUser("settings@example.com");
    await prisma.setting.create({ data: { userId: user.id, aiApiKey: "sk-secret" } });
    const connection = await connect(user.id, "Claude");

    await asAssistant(user, connection, () => tools.updateSearchPreferencesTool({ followUpRuleDays: 5 }));
    const change = await prisma.mcpChange.findFirstOrThrow({ where: { userId: user.id } });
    expect(JSON.parse(change.fields)).toEqual(["followUpRuleDays"]);
    expect(`${change.before}${change.after}`).not.toContain("sk-secret");
  });

  it("never undoes another account's change, and an assistant never undoes", async () => {
    const tools = await import("@/lib/mcp/full-access-tools");
    const { undoMcpChanges } = await import("@/lib/actions/mcp-history");
    const user = await createUser("owner-undo@example.com", { headline: "Avant" });
    const intruder = await createUser("intruder-undo@example.com");
    const connection = await connect(user.id, "Claude");

    await asAssistant(user, connection, () => tools.updateCandidateProfileTool({ headline: "Après" }));
    const change = await prisma.mcpChange.findFirstOrThrow({ where: { userId: user.id } });

    expect(await asOwner(intruder, () => undoMcpChanges([change.id], true))).toEqual({ undone: 0, conflicts: [], errors: [] });
    await expect(asAssistant(user, connection, () => undoMcpChanges([change.id], true))).rejects.toThrow(/propriétaire/);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).headline).toBe("Après");
  });

  it("groups changes into sessions by connection and pause", async () => {
    const { groupIntoSessions } = await import("@/lib/mcp/change-log");
    const at = (minutes: number) => new Date(Date.UTC(2027, 0, 1, 12, minutes));
    const rows = [
      { id: "4", connectionId: "a", connectionName: "Claude", createdAt: at(50) },
      { id: "3", connectionId: "a", connectionName: "Claude", createdAt: at(40) },
      { id: "2", connectionId: "b", connectionName: "ChatGPT", createdAt: at(30) },
      { id: "1", connectionId: "b", connectionName: "ChatGPT", createdAt: at(-5) },
    ];
    expect(groupIntoSessions(rows).map((session) => session.rows.map((row) => row.id))).toEqual([["4", "3"], ["2"], ["1"]]);
  });
});
