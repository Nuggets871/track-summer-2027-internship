import { describe, expect, it } from "vitest";
import { accountsToCsv, adminFilterHref, filterAccounts, paginate, readAdminFilter, EMPTY_ADMIN_FILTER } from "@/lib/admin-filter";
import type { AdminAccount } from "@/lib/data/admin";

const now = Date.now();

function account(overrides: Partial<AdminAccount>): AdminAccount {
  return {
    id: "u1",
    email: "someone@example.com",
    name: "Someone",
    isAdmin: false,
    emailVerifiedAt: new Date(),
    createdAt: new Date(now - 10 * 86400000),
    lastSeenAt: new Date(now - 2 * 86400000),
    state: "active",
    purgeAt: null,
    counts: { applications: 3, documents: 1, leads: 2, activeSessions: 1 },
    xp: 0,
    lastActivityAt: new Date(now - 2 * 86400000),
    ...overrides,
  };
}

const cutoff = now - 30 * 86400000;

describe("admin filter", () => {
  const accounts = [
    account({ id: "a", email: "claire@example.com", name: "Claire Dupont", isAdmin: true }),
    account({ id: "b", email: "marc@example.com", name: "Marc Petit" }),
    account({ id: "c", email: "old@example.com", name: "Vieil Inactif", lastSeenAt: new Date(now - 60 * 86400000) }),
    account({ id: "d", email: "gone@example.com", name: "Parti", state: "suspended" }),
    account({ id: "e", email: "bin@example.com", name: "En corbeille", state: "bin" }),
    account({ id: "f", email: "never@example.com", name: "Jamais vu", lastSeenAt: null }),
  ];

  it("shows everything with an empty filter", () => {
    expect(filterAccounts(accounts, EMPTY_ADMIN_FILTER, cutoff)).toHaveLength(6);
  });

  it("matches the name and the address, ignoring case", () => {
    expect(filterAccounts(accounts, { ...EMPTY_ADMIN_FILTER, query: "CLAIR" }, cutoff).map((a) => a.id)).toEqual(["a"]);
    expect(filterAccounts(accounts, { ...EMPTY_ADMIN_FILTER, query: "marc@" }, cutoff).map((a) => a.id)).toEqual(["b"]);
  });

  it("filters by state and by administrator flag", () => {
    expect(filterAccounts(accounts, { ...EMPTY_ADMIN_FILTER, state: "bin" }, cutoff).map((a) => a.id)).toEqual(["e"]);
    expect(filterAccounts(accounts, { ...EMPTY_ADMIN_FILTER, adminsOnly: true }, cutoff).map((a) => a.id)).toEqual(["a"]);
  });

  it("counts the quiet and the never-seen as inactive, but never a closed account", () => {
    expect(filterAccounts(accounts, { ...EMPTY_ADMIN_FILTER, inactiveOnly: true }, cutoff).map((a) => a.id)).toEqual(["c", "f"]);
  });

  it("reads its settings back from a URL, ignoring unknown values", () => {
    expect(readAdminFilter({ q: " claire ", state: "suspended", inactive: "1" })).toEqual({ query: "claire", state: "suspended", inactiveOnly: true, adminsOnly: false, page: 1 });
    expect(readAdminFilter({ state: "deleted" }).state).toBe("all");
    expect(readAdminFilter({})).toEqual(EMPTY_ADMIN_FILTER);
  });

  it("reads the page number, and treats a missing or absurd one as the first", () => {
    expect(readAdminFilter({ page: "3" }).page).toBe(3);
    expect(readAdminFilter({ page: "0" }).page).toBe(1);
    expect(readAdminFilter({ page: "-2" }).page).toBe(1);
    expect(readAdminFilter({ page: "beaucoup" }).page).toBe(1);
  });

  it("carries the page in the URL only beyond the first", () => {
    expect(adminFilterHref({ ...EMPTY_ADMIN_FILTER, page: 2 })).toBe("/admin?page=2");
    expect(adminFilterHref(EMPTY_ADMIN_FILTER)).toBe("/admin");
  });

  it("keeps the page in step with a change of filter: a new filter starts at 1", () => {
    // The toolbar always sends page 1 next to the new filter, and the page
    // reads both back in the same order it wrote them.
    const href = adminFilterHref({ ...EMPTY_ADMIN_FILTER, state: "bin", page: 1 });
    expect(href).toBe("/admin?state=bin");
    expect(readAdminFilter(Object.fromEntries(new URL(href, "http://x").searchParams))).toMatchObject({ state: "bin", page: 1 });
  });

  it("builds the URL a filter stands for, and back", () => {
    const filter = { query: "marc", state: "active" as const, inactiveOnly: true, adminsOnly: false, page: 1 };
    expect(adminFilterHref(filter)).toBe("/admin?q=marc&state=active&inactive=1");
    expect(adminFilterHref(EMPTY_ADMIN_FILTER)).toBe("/admin");
  });
});

describe("pages", () => {
  const items = Array.from({ length: 53 }, (_, index) => index);

  it("splits the list into pages of 25", () => {
    const first = paginate(items, 1);
    expect(first).toMatchObject({ page: 1, pages: 3 });
    expect(first.rows).toHaveLength(25);
    expect(first.rows[0]).toBe(0);
    expect(paginate(items, 3)).toMatchObject({ page: 3 });
    expect(paginate(items, 3).rows[0]).toBe(50);
  });

  it("answers with the last page when the URL asks for one too far", () => {
    expect(paginate(items, 99)).toMatchObject({ page: 3 });
  });

  it("always has one page, even for an empty list", () => {
    expect(paginate([], 1)).toMatchObject({ rows: [], page: 1, pages: 1 });
  });
});

describe("accounts to CSV", () => {
  it("writes a semicolon-separated file Excel reads, with a BOM", () => {
    const csv = accountsToCsv([account({ name: "Dupont, Claire", email: "claire@example.com" })]);
    const [header, row] = csv.replace(/^\ufeff/, "").split("\r\n");
    expect(header.split(";")[0]).toBe("Nom");
    expect(row).toContain('"Dupont, Claire"');
    expect(csv.startsWith("\ufeff")).toBe(true);
  });

  it("never includes personal content, only counters", () => {
    const csv = accountsToCsv([account({})]);
    expect(csv).not.toMatch(/cvRawText|coverLetter|notes/i);
    expect(csv).toContain("Candidatures");
  });
});
