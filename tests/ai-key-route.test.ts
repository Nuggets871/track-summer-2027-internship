/**
 * The route the two AI screens ask "does this key work?".
 *
 * It must refuse an unsigned-in caller, refuse garbage before spending a
 * request, and hand back the vendor's verdict when the call goes through, all
 * without writing the key anywhere. The fetch stub stands in for the provider:
 * no key in this repo, and none wanted.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "./test-database";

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
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_HANDLER;404" });
  },
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${url};200;` });
  },
}));


beforeAll(() => {
  resetTestDatabase();
});

afterEach(async () => {
  const { prisma } = await import("@/lib/prisma");
  await prisma.user.deleteMany({ where: { email: { startsWith: "ai-check-" } } });
  globalThis.__testSession = undefined;
  vi.unstubAllGlobals();
});

async function signedInAccount() {
  const { prisma } = await import("@/lib/prisma");
  const { signInAs } = await import("./session-harness");
  const user = await prisma.user.create({
    data: { email: "ai-check-user@example.com", passwordHash: "!legacy-account", name: "Test", settings: { create: {} } },
  });
  await signInAs(user.id);
  return user;
}

function post(body: unknown) {
  return new Request("http://localhost/api/ai/probe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/ai/probe", () => {
  it("answers 401 to a caller who is not signed in", async () => {
    const { POST } = await import("@/app/api/ai/probe/route");
    const response = await POST(post({ provider: "deepseek", apiKey: "sk-" + "a".repeat(32) }));
    expect(response.status).toBe(401);
  });

  it("refuses an unknown provider without calling anything", async () => {
    await signedInAccount();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("@/app/api/ai/probe/route");
    const response = await POST(post({ provider: "nope" }));
    expect(await response.json()).toMatchObject({ ok: false, title: "Fournisseur inconnu" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a custom address that is not a URL, without calling anything", async () => {
    await signedInAccount();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("@/app/api/ai/probe/route");
    const response = await POST(post({ provider: "custom", model: "llama3", baseUrl: "localhost:11434" }));
    expect(await response.json()).toMatchObject({ ok: false, title: "Adresse invalide" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers success when the vendor accepts the key", async () => {
    await signedInAccount();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 })),
    );

    const { POST } = await import("@/app/api/ai/probe/route");
    const data = await (await POST(post({ provider: "deepseek", apiKey: "sk-" + "b".repeat(32) }))).json();
    expect(data.ok).toBe(true);
    expect(data.message).toContain("DeepSeek");
  });

  it("answers with the cause when the vendor refuses the key", async () => {
    await signedInAccount();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { message: "Authentication Fails" } }), { status: 401 })),
    );

    const { POST } = await import("@/app/api/ai/probe/route");
    const data = await (await POST(post({ provider: "mistral", apiKey: "c".repeat(32) }))).json();
    expect(data).toMatchObject({ ok: false, title: "Clé refusée" });
    expect(data.detail).toContain("Authentication Fails");
  });

  it("never writes the tested key into the account's settings", async () => {
    const user = await signedInAccount();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 })),
    );

    const { POST } = await import("@/app/api/ai/probe/route");
    await POST(post({ provider: "deepseek", apiKey: "sk-" + "d".repeat(32) }));

    const { prisma } = await import("@/lib/prisma");
    const row = await prisma.setting.findUniqueOrThrow({ where: { userId: user.id } });
    expect(row.aiApiKey).toBeNull();
  });
});
