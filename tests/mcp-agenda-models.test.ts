import { prisma } from "@/lib/prisma";

/**
 * The newer assistant tools: today's agenda, the document models, and the
 * bell alert an assistant's session leaves.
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

const DAY = 86_400_000;

async function createUser(email: string, data: Record<string, unknown> = {}) {
  return prisma.user.create({ data: { email, name: email, passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==", ...data } });
}

async function connect(userId: string, name: string, access: "STANDARD" | "FULL") {
  const { hashMcpKey, newMcpKey } = await import("@/lib/mcp/connections");
  const key = newMcpKey();
  const connection = await prisma.mcpConnection.create({ data: { userId, name, access, tokenHash: hashMcpKey(key), tokenHint: key.slice(-4) } });
  return { key, connection };
}

async function createApplication(userId: string, title: string, stageKey: string, data: Record<string, unknown> = {}) {
  const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");
  const stages = await ensureApplicationPipelineStages();
  const company = await prisma.company.create({ data: { name: `${title} Co` } });
  return prisma.application.create({
    data: { userId, title, companyId: company.id, statusId: stages.find((stage) => stage.key === stageKey)!.id, applicationType: "ADVERTISED", ...data },
  });
}

async function as<T>(user: { id: string; email: string }, connection: { id: string; name: string } | null, access: "STANDARD" | "FULL", callback: () => Promise<T>) {
  const { runAsUser } = await import("@/lib/auth/request-user");
  return runAsUser({ id: user.id, email: user.email, ...(connection ? { mcpConnection: { id: connection.id, name: connection.name, access } } : {}) }, callback);
}

describe("getTodayAgenda", () => {
  it("lists what is due today, most pressing first, on this account only", async () => {
    const { getTodayAgenda } = await import("@/lib/mcp/application-tools");
    const user = await createUser("agenda@example.com");
    const other = await createUser("agenda-other@example.com");
    const { connection } = await connect(user.id, "Claude", "STANDARD");

    const nearDeadline = await createApplication(user.id, "Deadline", "PREPARING", { deadline: new Date(Date.now() + 2 * DAY) });
    await createApplication(user.id, "Envoyée deadline", "APPLIED", { deadline: new Date(Date.now() + DAY), appliedAt: new Date() });
    const followUp = await createApplication(user.id, "Relance", "APPLIED", { appliedAt: new Date(Date.now() - 8 * DAY), followUpAt: new Date(Date.now() - DAY) });
    const ready = await createApplication(user.id, "Prête", "PREPARING");
    await prisma.coverLetter.create({ data: { applicationId: ready.id, content: "Lettre" } });
    await prisma.generatedCv.create({ data: { applicationId: ready.id, content: "{}" } });
    await createApplication(user.id, "Plus tard", "SAVED", { deadline: new Date(Date.now() + 30 * DAY) });
    await createApplication(other.id, "Autre compte", "PREPARING", { deadline: new Date(Date.now() + DAY) });
    await prisma.lead.create({ data: { userId: user.id, company: "Piste" } });

    const agenda = await as(user, connection, "STANDARD", () => getTodayAgenda());
    expect(agenda.items.map((item) => [item.kind, item.applicationId])).toEqual([
      ["deadline", nearDeadline.id],
      ["followUp", followUp.id],
      ["readyToSend", ready.id],
    ]);
    expect(agenda.items[0].what).toBe("Date limite dans 2 j");
    expect(agenda.leadsToSort).toBe(1);
  });
});

describe("Document models", () => {
  it("tells a standard connection what exists, and only a full one reads the texts", async () => {
    const { getDocumentModels } = await import("@/lib/mcp/application-tools");
    const user = await createUser("models@example.com", { spontaneousMessageReference: "Bonjour, je vous écris…", coverLetterReference: "Madame, Monsieur" });
    const standard = await connect(user.id, "Standard", "STANDARD");
    const full = await connect(user.id, "Complet", "FULL");

    const seenByStandard = await as(user, standard.connection, "STANDARD", () => getDocumentModels());
    expect(seenByStandard.spontaneousMessage).toEqual({ present: true, length: 23 });
    expect(JSON.stringify(seenByStandard)).not.toContain("Bonjour");
    expect(seenByStandard.cvTemplate).toEqual({ present: false });

    const seenByFull = await as(user, full.connection, "FULL", () => getDocumentModels());
    expect(seenByFull.spontaneousMessage.text).toBe("Bonjour, je vous écris…");
  });

  it("lets a full connection replace the example email, tracked in the history", async () => {
    const { setSpontaneousMessageReferenceTool } = await import("@/lib/mcp/full-access-tools");
    const user = await createUser("models-full@example.com", { spontaneousMessageReference: "Ancien" });
    const { connection } = await connect(user.id, "Claude", "FULL");

    await as(user, connection, "FULL", () => setSpontaneousMessageReferenceTool("Nouveau mail"));
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).spontaneousMessageReference).toBe("Nouveau mail");
    const change = await prisma.mcpChange.findFirstOrThrow({ where: { userId: user.id } });
    expect(change.label).toBe("Mail spontané modèle");
    await expect(as(user, (await connect(user.id, "Std", "STANDARD")).connection, "STANDARD", () => setSpontaneousMessageReferenceTool("x"))).rejects.toThrow(/accès standard/);
  });

  it("lists the new tools to a standard connection", async () => {
    const { POST } = await import("@/app/mcp/route");
    const user = await createUser("models-list@example.com");
    const { key } = await connect(user.id, "Standard", "STANDARD");
    const response = await POST(
      new Request(`http://localhost/mcp?key=${key}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      }),
    );
    const text = await response.text();
    const json = text.trim().startsWith("{") ? text : (text.split("\n").find((line) => line.startsWith("data:"))?.slice(5) ?? "{}");
    const names = JSON.parse(json).result.tools.map((tool: { name: string }) => tool.name);
    expect(names).toEqual(expect.arrayContaining(["getTodayAgenda", "getDocumentModels", "generateSpontaneousMessage", "adaptCvToTemplate"]));
    expect(names).not.toContain("setSpontaneousMessageReference");
  });
});

describe("Bell alert for an assistant session", () => {
  it("shows one alert per session, which goes once everything is undone", async () => {
    const { appendNote } = await import("@/lib/mcp/application-tools");
    const { getSmartAlerts } = await import("@/lib/data/notifications");
    const { undoMcpChanges } = await import("@/lib/actions/mcp-history");
    const user = await createUser("bell@example.com");
    const { connection } = await connect(user.id, "ChatGPT", "STANDARD");
    const application = await createApplication(user.id, "Bell", "SAVED");

    await as(user, connection, "STANDARD", async () => {
      await appendNote(application.id, { note: "Premier échange" });
      await appendNote(application.id, { note: "Deuxième échange" });
    });

    const alerts = (await as(user, null, "STANDARD", () => getSmartAlerts())).filter((alert) => alert.category === "assistant");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ message: "ChatGPT a fait 2 modifications", href: "/agent?tab=historique", read: false });

    const ids = (await prisma.mcpChange.findMany({ where: { userId: user.id } })).map((change) => change.id);
    expect((await as(user, null, "STANDARD", () => undoMcpChanges(ids))).undone).toBe(2);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).notes).toBeNull();
    const after = (await as(user, null, "STANDARD", () => getSmartAlerts())).filter((alert) => alert.category === "assistant");
    expect(after).toHaveLength(0);
  });
});
