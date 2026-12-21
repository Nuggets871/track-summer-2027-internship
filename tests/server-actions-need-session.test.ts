/**
 * Server actions can be called by anyone who finds their id in a page. The
 * ones that fetch a page, spend an AI key or unzip a file must check the
 * session before doing any of it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "./test-database";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers({ "x-forwarded-for": "127.0.0.1" }),
}));

vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));

beforeAll(() => {
  resetTestDatabase();
});

afterAll(async () => {
  vi.unstubAllGlobals();
  const { prisma } = await import("@/lib/prisma");
  await prisma.$disconnect();
});

describe("server actions without a session", () => {
  it("never fetch, call the AI or read the file", async () => {
    const fetchSpy = vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } }));
    vi.stubGlobal("fetch", fetchSpy);
    const { analyzeJobUrl, analyzeJobText } = await import("@/lib/actions/job-import");
    const { testAiConnection } = await import("@/lib/actions/ai-settings");
    const { importCvTemplate } = await import("@/lib/actions/document-models");

    await expect(analyzeJobUrl("https://example.com/offre")).rejects.toThrow();
    await expect(analyzeJobText("Stage data analyst chez Exemple, six mois à Paris, Python et SQL demandés.")).rejects.toThrow();
    await expect(testAiConnection()).rejects.toThrow();
    const formData = new FormData();
    formData.append("file", new File([new Uint8Array(10)], "cv.docx"));
    await expect(importCvTemplate(formData)).rejects.toThrow();

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
