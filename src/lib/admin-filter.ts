import type { AdminAccount, AdminAccountState } from "@/lib/data/admin";

/**
 * What the admin screen shows of its accounts.
 *
 * Kept apart from the page so it can be tested on its own, and from the data
 * layer so filtering happens on the list already in memory rather than with a
 * second round trip to the database.
 */

export type AdminFilter = {
  /** Free text matched against the name and the address, case-insensitive. */
  query: string;
  state: AdminAccountState | "all";
  /** Only accounts that never signed in or went quiet for INACTIVE_AFTER_DAYS. */
  inactiveOnly: boolean;
  /** Only accounts carrying the administrator flag. */
  adminsOnly: boolean;
  /** 1-based, counted on the filtered list. */
  page: number;
};

export const EMPTY_ADMIN_FILTER: AdminFilter = { query: "", state: "all", inactiveOnly: false, adminsOnly: false, page: 1 };

/** Too many rows at once to read, too slow to send on a phone: the table
 * shows a page of 25 and says how many pages there are. */
export const ADMIN_PAGE_SIZE = 25;

/** Filter settings live in the URL, so a filtered view can be bookmarked or
 * sent; this reads them back, ignoring anything it does not recognise. */
export function readAdminFilter(params: Record<string, string | string[] | undefined>): AdminFilter {
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const state = one(params.state);
  const page = Number.parseInt(one(params.page), 10);
  return {
    query: one(params.q).trim(),
    state: state === "active" || state === "suspended" || state === "bin" ? state : "all",
    inactiveOnly: one(params.inactive) === "1",
    adminsOnly: one(params.admin) === "1",
    page: Number.isFinite(page) && page > 1 ? page : 1,
  };
}

/** The same filter as a query string, so the page can build its links. The
 * first page is left out: "/admin" is the plain view. */
export function adminFilterHref(filter: AdminFilter): string {
  const params = new URLSearchParams();
  if (filter.query) params.set("q", filter.query);
  if (filter.state !== "all") params.set("state", filter.state);
  if (filter.inactiveOnly) params.set("inactive", "1");
  if (filter.adminsOnly) params.set("admin", "1");
  if (filter.page > 1) params.set("page", String(filter.page));
  const query = params.toString();
  return query ? `/admin?${query}` : "/admin";
}

/** True when the administrator narrowed the list, so the page can say so. */
export function isAdminFiltered(filter: AdminFilter): boolean {
  return Boolean(filter.query) || filter.state !== "all" || filter.inactiveOnly || filter.adminsOnly;
}

export function filterAccounts(accounts: AdminAccount[], filter: AdminFilter, inactiveCutoff: number): AdminAccount[] {
  const needle = filter.query.toLowerCase();
  return accounts.filter((account) => {
    if (filter.state !== "all" && account.state !== filter.state) return false;
    if (filter.adminsOnly && !account.isAdmin) return false;
    if (filter.inactiveOnly && (account.state !== "active" || (account.lastSeenAt && account.lastSeenAt.getTime() >= inactiveCutoff))) {
      return false;
    }
    if (needle && !`${account.name} ${account.email}`.toLowerCase().includes(needle)) return false;
    return true;
  });
}

/**
 * The slice of a list one page shows.
 *
 * A URL can ask for page 99 of a list that has 2: the last page is returned
 * rather than an empty table that reads like "no account matches".
 */
export function paginate<T>(items: T[], page: number, size = ADMIN_PAGE_SIZE): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: items.slice((current - 1) * size, current * size), page: current, pages };
}

/**
 * The accounts as a CSV, for a spreadsheet or a quick audit.
 *
 * No personal content, only what the screen shows: identity, state, dates and
 * counters. The file is prefixed so Excel reads the accents correctly.
 */
export function accountsToCsv(accounts: AdminAccount[]): string {
  const header = ["Nom", "Adresse", "État", "Administrateur", "Adresse vérifiée", "Inscrit le", "Vu le", "Candidatures", "Documents", "Pistes", "Sessions ouvertes"];
  const escape = (value: string) => (/[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : "");
  const rows = accounts.map((account) => [
    account.name,
    account.email,
    account.state === "bin" ? "corbeille" : account.state === "suspended" ? "suspendu" : "actif",
    account.isAdmin ? "oui" : "non",
    account.emailVerifiedAt ? "oui" : "non",
    day(account.createdAt),
    day(account.lastSeenAt),
    String(account.counts.applications),
    String(account.counts.documents),
    String(account.counts.leads),
    String(account.counts.activeSessions),
  ]);
  return "\ufeff" + [header, ...rows].map((row) => row.map(escape).join(";")).join("\r\n");
}
