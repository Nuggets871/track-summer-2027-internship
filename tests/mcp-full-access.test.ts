import { prisma } from "@/lib/prisma";

/**
 * Full access for an MCP connection: only a connection its owner raised to
 * FULL lists and runs the editing tools, a standard one keeps today's tools,
 * and even a full one never reaches another account's rows.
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

const EDITING_TOOLS = ["updateCandidateProfile", "saveCoverLetter", "saveCv", "saveCompatibility", "uploadDocument", "deleteApplication"];

async function createUser(email: string, data: Record<string, unknown> = {}) {
  return prisma.user.create({ data: { email, name: email, passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==", ...data } });
}

async function connect(userId: string, name: string, access: "STANDARD" | "FULL") {
  const { hashMcpKey, newMcpKey } = await import("@/lib/mcp/connections");
  const key = newMcpKey();
  const connection = await prisma.mcpConnection.create({ data: { userId, name, access, tokenHash: hashMcpKey(key), tokenHint: key.slice(-4) } });
  return { key, connection };
}

async function createApplication(userId: string, title: string) {
  const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");
  const stages = await ensureApplicationPipelineStages();
  const company = await prisma.company.create({ data: { name: `${title} Co` } });
  return prisma.application.create({
    data: { userId, title, companyId: company.id, statusId: stages[0].id, applicationType: "ADVERTISED" },
  });
}

function rpc(key: string, method: string, params: Record<string, unknown> = {}) {
  return new Request(`http://localhost/mcp?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

async function rpcResult(response: Response) {
  const text = await response.text();
  const json = text.trim().startsWith("{") ? text : (text.split("\n").find((line) => line.startsWith("data:"))?.slice(5) ?? "{}");
  return JSON.parse(json).result;
}

async function listedTools(key: string): Promise<string[]> {
  const { POST } = await import("@/app/mcp/route");
  const result = await rpcResult(await POST(rpc(key, "tools/list")));
  return result.tools.map((tool: { name: string }) => tool.name);
}

/** Runs a callback as an MCP call of the given connection. */
async function asConnection<T>(user: { id: string; email: string }, connection: { id: string; name: string }, access: "STANDARD" | "FULL", callback: () => Promise<T>) {
  const { runAsUser } = await import("@/lib/auth/request-user");
  return runAsUser({ id: user.id, email: user.email, mcpConnection: { id: connection.id, name: connection.name, access } }, callback);
}

describe("MCP access levels", () => {
  it("lists the editing tools to a full connection only", async () => {
    const user = await createUser("levels@example.com");
    const standard = await connect(user.id, "Standard", "STANDARD");
    const full = await connect(user.id, "Complet", "FULL");

    const standardTools = await listedTools(standard.key);
    const fullTools = await listedTools(full.key);

    expect(standardTools).toContain("addInternships");
    for (const tool of EDITING_TOOLS) {
      expect(standardTools).not.toContain(tool);
      expect(fullTools).toContain(tool);
    }
    // Never a tool that touches the connections or the account itself.
    expect(fullTools.some((tool) => /connection|access|password|apikey|deleteAccount/i.test(tool))).toBe(false);
  });

  it("follows a change of access on the next call, with the same key", async () => {
    const user = await createUser("switch@example.com");
    const { key, connection } = await connect(user.id, "Bascule", "STANDARD");
    expect(await listedTools(key)).not.toContain("saveCv");
    await prisma.mcpConnection.update({ where: { id: connection.id }, data: { access: "FULL" } });
    expect(await listedTools(key)).toContain("saveCv");
  });

  it("refuses an editing tool to a standard connection even when called directly", async () => {
    const { updateCandidateProfileTool } = await import("@/lib/mcp/full-access-tools");
    const user = await createUser("direct@example.com", { firstName: "Léa" });
    const { connection } = await connect(user.id, "Standard", "STANDARD");
    await expect(asConnection(user, connection, "STANDARD", () => updateCandidateProfileTool({ firstName: "Autre" }))).rejects.toThrow(/accès standard/);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).firstName).toBe("Léa");
  });
});

describe("Full access tools", () => {
  it("changes only the profile fields given, and adds or removes skills", async () => {
    const { updateCandidateProfileTool } = await import("@/lib/mcp/full-access-tools");
    const user = await createUser("profile@example.com", {
      firstName: "Léa",
      phone: "0600000000",
      skills: JSON.stringify(["Python", "Excel"]),
      experiences: JSON.stringify([{ title: "Analyste", company: "Acme", startDate: "2025-01", endDate: null, missions: ["Tableaux de bord"] }]),
    });
    const { connection } = await connect(user.id, "Complet", "FULL");

    const result = await asConnection(user, connection, "FULL", () =>
      updateCandidateProfileTool({ headline: "Étudiante en data", addSkills: ["SQL"], removeSkills: ["excel"] }),
    );

    expect(result.changed).toEqual(expect.arrayContaining(["headline", "addSkills", "removeSkills"]));
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.headline).toBe("Étudiante en data");
    expect(stored.firstName).toBe("Léa");
    expect(stored.phone).toBe("0600000000");
    expect(JSON.parse(stored.skills ?? "[]")).toEqual(["Python", "SQL"]);
    expect(JSON.parse(stored.experiences ?? "[]")[0].company).toBe("Acme");
    expect(stored.email).toBe("profile@example.com");
  });

  it("saves the assistant's compatibility, letter, CV and document on its own account", async () => {
    const tools = await import("@/lib/mcp/full-access-tools");
    const user = await createUser("writer@example.com");
    const { connection } = await connect(user.id, "Claude perso", "FULL");
    const application = await createApplication(user.id, "Stage data");

    await asConnection(user, connection, "FULL", async () => {
      await tools.saveCompatibilityTool(application.id, {
        matchScore: 77.6,
        eligibilityStatus: "LIKELY_ELIGIBLE",
        recommendation: "Candidate.",
        strengths: ["SQL"],
        factors: [{ key: "skills", label: "Compétences", value: 80, weight: 50 }],
      });
      await tools.saveCoverLetterTool(application.id, "Première version.");
      await tools.saveCoverLetterTool(application.id, "Deuxième version.", "FR");
      await tools.saveCvTool(application.id, { headline: "Data", summary: null, sections: [{ title: "Expériences", entries: [{ heading: "Analyste", bullets: ["SQL"] }] }] }, { language: "FR" });
      await tools.uploadDocumentTool({ applicationId: application.id, fileName: "notes.md", category: "OTHER", text: "# Notes" });
    });

    const analysis = await prisma.jobAnalysis.findUniqueOrThrow({ where: { applicationId: application.id } });
    expect(analysis.extractionMethod).toBe("ASSISTANT");
    expect(analysis.matchScore).toBe(78);
    expect(JSON.parse(analysis.matchBreakdown ?? "[]")[0].contribution).toBe(40);

    const letter = await prisma.coverLetter.findUniqueOrThrow({ where: { applicationId: application.id } });
    expect(letter.content).toBe("Deuxième version.");
    expect(JSON.parse(letter.revisionHistory ?? "[]")[0].content).toBe("Première version.");

    const cv = await prisma.generatedCv.findUniqueOrThrow({ where: { applicationId: application.id } });
    expect(JSON.parse(cv.content ?? "{}").sections[0].entries[0].heading).toBe("Analyste");

    const document = await prisma.document.findFirstOrThrow({ where: { applicationId: application.id } });
    expect(document.name).toBe("notes");
    const { rm } = await import("node:fs/promises");
    await rm(`${process.cwd()}/uploads/${document.filePath}`, { force: true });

    const timeline = await prisma.activity.findMany({ where: { applicationId: application.id } });
    expect(timeline.some((entry) => entry.summary.includes("Claude perso"))).toBe(true);
  });

  it("puts an application in the bin, never purges it, and never reaches another account", async () => {
    const tools = await import("@/lib/mcp/full-access-tools");
    const user = await createUser("bin@example.com");
    const other = await createUser("other-bin@example.com");
    const { connection } = await connect(user.id, "Complet", "FULL");
    const own = await createApplication(user.id, "Stage à jeter");
    const foreign = await createApplication(other.id, "Stage d'un autre");

    await asConnection(user, connection, "FULL", () => tools.deleteApplicationTool(own.id));
    expect((await prisma.application.findUniqueOrThrow({ where: { id: own.id } })).deletedAt).not.toBeNull();

    await expect(asConnection(user, connection, "FULL", () => tools.deleteApplicationTool(foreign.id))).rejects.toThrow(/introuvable/);
    await expect(asConnection(user, connection, "FULL", () => tools.saveCoverLetterTool(foreign.id, "Intrusion"))).rejects.toThrow(/introuvable/);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: foreign.id } })).deletedAt).toBeNull();
    expect(await prisma.coverLetter.findUnique({ where: { applicationId: foreign.id } })).toBeNull();
  });
});
