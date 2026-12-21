import { afterEach, describe, expect, it, vi } from "vitest";
import { assertPublicHttpUrl, fetchPublicUrl } from "@/lib/url-safety";

/**
 * The guard on every URL the server fetches for a user: private, loopback and
 * metadata addresses are refused, at the first request and at each redirect.
 */
afterEach(() => {
  vi.unstubAllGlobals();
});

const PUBLIC_PAGE = "http://93.184.216.34/offre";

describe("public URL guard", () => {
  it("refuses private, loopback and metadata addresses, and other schemes", async () => {
    for (const url of ["http://127.0.0.1/", "http://10.0.0.5/", "http://169.254.169.254/latest", "http://localhost:3000/", "file:///etc/passwd", "http://[::1]/"]) {
      await expect(assertPublicHttpUrl(url), url).rejects.toThrow();
    }
    await expect(assertPublicHttpUrl(PUBLIC_PAGE)).resolves.toBeInstanceOf(URL);
  });

  it("follows a redirect to a public page", async () => {
    const fetchSpy = vi.fn(async (target: URL) =>
      target.pathname === "/offre" ? new Response(null, { status: 302, headers: { location: "/offre-2" } }) : new Response("ok"),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const response = await fetchPublicUrl(PUBLIC_PAGE);
    expect(await response.text()).toBe("ok");
    expect(fetchSpy.mock.calls.map(([target]) => String(target))).toEqual([PUBLIC_PAGE, "http://93.184.216.34/offre-2"]);
  });

  it("refuses a redirect to a private address without fetching it", async () => {
    const fetchSpy = vi.fn(async () => new Response(null, { status: 301, headers: { location: "http://127.0.0.1:5432/" } }));
    vi.stubGlobal("fetch", fetchSpy);
    await expect(fetchPublicUrl(PUBLIC_PAGE)).rejects.toThrow(/privée/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("stops an endless chain of redirects", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 302, headers: { location: PUBLIC_PAGE } })));
    await expect(fetchPublicUrl(PUBLIC_PAGE)).rejects.toThrow(/redirections/);
  });
});
