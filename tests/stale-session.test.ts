/**
 * A session cookie that no longer matches a session.
 *
 * The proxy only checks that the cookie exists, so a stale one used to send
 * the browser between / and /connexion until it gave up on too many
 * redirects. Pages now send such a visitor through a route that clears the
 * cookie, and that route never signs out a visitor whose session is valid.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { installSessionMock, signInAs, signOutInTest, testUser } from "./session-harness";
import { resetTestDatabase } from "./test-database";

installSessionMock();
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_HANDLER;404" });
  },
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${url};307;` });
  },
}));

beforeAll(() => {
  resetTestDatabase();
});

afterEach(() => {
  signOutInTest();
});

async function redirectTarget(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    const digest = (error as { digest?: string }).digest ?? "";
    return digest.split(";")[2] ?? null;
  }
}

describe("requireUser with a stale cookie", () => {
  it("sends a visitor without a cookie straight to the sign-in screen", async () => {
    const { requireUser } = await import("@/lib/auth/dal");
    expect(await redirectTarget(requireUser)).toBe("/connexion");
  });

  it("sends a visitor with an unknown cookie through the clearing route", async () => {
    globalThis.__testSession = "session-qui-n-existe-plus";
    const { requireUser, STALE_SESSION_PATH } = await import("@/lib/auth/dal");
    expect(await redirectTarget(requireUser)).toBe(STALE_SESSION_PATH);
  });

  it("lets a visitor with a valid session through", async () => {
    const user = await testUser();
    await signInAs(user.id);
    const { requireUser } = await import("@/lib/auth/dal");
    expect((await requireUser()).id).toBe(user.id);
  });
});

describe("the clearing route", () => {
  it("deletes an unknown cookie and opens the sign-in screen", async () => {
    globalThis.__testSession = "session-qui-n-existe-plus";
    const { GET } = await import("@/app/api/auth/session-expiree/route");
    const response = await GET();
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/connexion");
    expect(response.headers.get("set-cookie")).toMatch(/sc_session=;/);
  });

  it("keeps a valid session and goes home", async () => {
    const user = await testUser();
    await signInAs(user.id);
    const { GET } = await import("@/app/api/auth/session-expiree/route");
    const response = await GET();
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
