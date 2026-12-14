import Link from "next/link";
import { ChevronLeft, ChevronRight, ListChecks, ShieldAlert, UserCog, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth/dal";
import {
  ADMIN_ACTION_LABELS,
  actionDetail,
  getAdminOverview,
  purgeExpiredBinAccounts,
  ADMIN_BIN_DAYS,
  INACTIVE_AFTER_DAYS,
  type AdminAccount,
} from "@/lib/data/admin";
import { adminFilterHref, filterAccounts, isAdminFiltered, paginate, readAdminFilter, type AdminFilter } from "@/lib/admin-filter";
import { AdminToolbar } from "@/components/admin/admin-toolbar";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionList } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/empty-state";
import { AccountRow } from "@/components/admin/account-row";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/tooltip";

export const metadata = { title: "Administration · Stage Copilot" };

/** Never cached: each visit reads the accounts as they are now. */
export const dynamic = "force-dynamic";

/**
 * Running the service, as opposed to the candidate's own screens.
 *
 * The guard is requireAdmin(), which reads the flag from the account row of
 * the session and answers "not found" to anyone else. The same guard runs in
 * every action this page calls, so nothing depends on the page being the only
 * door.
 */

const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** A counter above the table. Given an href it becomes a filter: the block
 * that says "3 suspendus" is the shortest way to those three accounts. */
function Stat({
  icon: Icon,
  label,
  value,
  hint,
  href,
  active,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  hint?: string;
  href?: string;
  active?: boolean;
}) {
  const body = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[20px] font-bold leading-none tabular-nums">{value}</p>
        <p className="mt-1 truncate text-[12px] text-muted-foreground">{label}</p>
        {hint && <p className="truncate text-[11px] text-subtle-foreground">{hint}</p>}
      </div>
    </>
  );

  if (!href) return <Card className="flex items-center gap-3 px-4 py-3">{body}</Card>;
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors hover:bg-surface-hover",
        active ? "border-primary/40 bg-primary-soft/40" : "border-border bg-surface",
      )}
    >
      {body}
    </Link>
  );
}

/** The row of links under the table, one per page. */
function Pager({ filter, page, pages }: { filter: AdminFilter; page: number; pages: number }) {
  if (pages <= 1) return null;
  const link = (target: number, label: React.ReactNode, disabled = false) =>
    disabled ? (
      <span className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] text-subtle-foreground opacity-45">{label}</span>
    ) : (
      <Link
        href={adminFilterHref({ ...filter, page: target })}
        className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium hover:bg-surface-hover"
      >
        {label}
      </Link>
    );

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2">
      <p className="text-[12px] tabular-nums text-muted-foreground">
        Page {page} sur {pages}
      </p>
      <div className="flex items-center gap-1">
        {link(page - 1, <>
          <ChevronLeft className="size-3.5" /> Précédent
        </>, page <= 1)}
        {link(page + 1, <>
          Suivant <ChevronRight className="size-3.5" />
        </>, page >= pages)}
      </div>
    </div>
  );
}

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const admin = await requireAdmin();
  // The bin promises 30 days, so the sweep runs when someone looks: no cron
  // to set up, and no account sitting erased-looking past its date.
  await purgeExpiredBinAccounts();
  const overview = await getAdminOverview();
  const filter = readAdminFilter(await searchParams);
  const now = overview.readAt;
  const cutoff = now.getTime() - INACTIVE_AFTER_DAYS * 24 * 60 * 60 * 1000;
  const matching = filterAccounts(overview.accounts, filter, cutoff);
  const { rows, page, pages } = paginate(matching, filter.page);
  const { counts, signals } = overview;
  const maxWeek = Math.max(1, ...signals.weeks.map((w) => Math.max(w.accounts, w.applications)));
  const filtered = isAdminFiltered(filter);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
          <ShieldAlert className="size-5 text-primary" /> Administration
        </h1>
        <p className="text-sm text-muted-foreground">Les comptes et leur état. Le contenu personnel (CV, notes, lettres) n&apos;est jamais lisible ici.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Users} label="Comptes ouverts" value={counts.accounts} hint={`${counts.signedInThisWeek} actifs cette semaine`} />
        <Stat icon={UserCog} label="Administrateurs" value={counts.admins} hint={signals.inactive > 0 ? `${signals.inactive} sans activité` : undefined} />
        <Stat
          icon={ShieldAlert}
          label="Suspendus"
          value={counts.suspended}
          href={adminFilterHref({ ...filter, state: filter.state === "suspended" ? "all" : "suspended", inactiveOnly: false, page: 1 })}
          active={filter.state === "suspended"}
        />
        <Stat
          icon={Users}
          label="Corbeille"
          value={counts.inBin}
          hint={`Effacés après ${ADMIN_BIN_DAYS} jours`}
          href={adminFilterHref({ ...filter, state: filter.state === "bin" ? "all" : "bin", inactiveOnly: false, page: 1 })}
          active={filter.state === "bin"}
        />
      </div>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-0.5">
          <h2 className="text-sm font-semibold text-foreground">8 dernières semaines</h2>
          <p className="text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-primary" /> inscriptions</span>
            <span className="mx-2 inline-flex items-center gap-1"><span className="size-2 rounded-full bg-accent" /> candidatures suivies</span>
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-surface px-4 py-3">
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-1 basis-[420px] items-end gap-x-2">
              {signals.weeks.map((week) => (
                <Hint key={week.label} label={`${week.accounts} inscription(s), ${week.applications} candidature(s)`}>
                <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div className="flex h-16 w-full items-end justify-center gap-[3px]">
                    <span className="w-2 max-w-2.5 flex-1 rounded-t-sm bg-primary" style={{ height: `${Math.max(2, (week.accounts / maxWeek) * 100)}%` }} />
                    <span className="w-2 max-w-2.5 flex-1 rounded-t-sm bg-accent" style={{ height: `${Math.max(2, (week.applications / maxWeek) * 100)}%` }} />
                  </div>
                  <span className="text-[10px] tabular-nums text-subtle-foreground">{week.label}</span>
                </div>
                </Hint>
              ))}
            </div>
            <p className="ml-auto text-[12px] text-muted-foreground sm:max-w-[220px] sm:text-right">
              {signals.inactive === 0 ? (
                <>Tous les comptes ont donné signe de vie depuis {INACTIVE_AFTER_DAYS} j</>
              ) : (
                <Link href={adminFilterHref({ ...filter, inactiveOnly: true, page: 1 })} className="font-medium text-primary hover:underline">
                  {signals.inactive} compte{signals.inactive > 1 ? "s" : ""} sans activité depuis {INACTIVE_AFTER_DAYS} j
                </Link>
              )}
            </p>
          </div>
        </div>
      </section>

      <AdminToolbar filter={filter} />

      <SectionList
        title="Comptes"
        count={matching.length}
        icon={Users}
        description={filtered ? "Filtrés." : "Corbeille et suspendus d'abord."}
        actions={
          filtered ? (
            <Link href="/admin" className="text-[12px] font-medium text-primary hover:underline">
              Effacer les filtres
            </Link>
          ) : undefined
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            size="sm"
            icon={Users}
            title="Aucun compte"
            description={overview.accounts.length > 0 ? "Aucun compte ne correspond à ce filtre." : undefined}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              {/* The minimum width keeps the eight columns readable instead of
                  squeezing the dates; below it, the table scrolls on its own,
                  starting from the account's name so the list still reads. */}
              <Table className="min-w-[820px] md:min-w-0">
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky left-0 z-[1] bg-surface">Compte</TableHead>
                    <TableHead>État</TableHead>
                    <TableHead>Adresse</TableHead>
                    <TableHead>Vu</TableHead>
                    <TableHead>Contenu</TableHead>
                    <TableHead>Sessions</TableHead>
                    <TableHead>Inscrit</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((account: AdminAccount) => (
                    <AccountRow key={account.id} account={account} isSelf={account.id === admin.id} now={now} />                  ))}
                </TableBody>
              </Table>
            </div>
            <Pager filter={filter} page={page} pages={pages} />
          </>
        )}
      </SectionList>

      <SectionList title="Journal" count={overview.recentActions.length} icon={ListChecks} description="Les 30 dernières actions d'administration.">
        {overview.recentActions.length === 0 ? (
          <EmptyState size="sm" icon={ListChecks} title="Aucune action" description="Ce que tu fais ici apparaît dans ce journal." />
        ) : (
          <ul className="divide-y divide-border">
            {overview.recentActions.map((entry) => {
              const detail = actionDetail(entry.action, entry.detail);
              return (
                <li key={entry.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-4 py-2 text-[13px]">
                  <span className="shrink-0 font-medium">{ADMIN_ACTION_LABELS[entry.action] ?? entry.action}</span>
                  {entry.targetId ? (
                    <Link href={adminFilterHref({ ...filter, query: entry.targetEmail, page: 1 })} className="truncate text-muted-foreground hover:text-foreground hover:underline">
                      {entry.targetEmail}
                    </Link>
                  ) : (
                    <span className="truncate text-muted-foreground">{entry.targetEmail}</span>
                  )}
                  {detail && <span className="text-[12px] text-subtle-foreground">· {detail}</span>}
                  <span className="ml-auto shrink-0 text-[11px] tabular-nums text-subtle-foreground">
                    {entry.adminEmail} · {dateTimeFormat.format(entry.createdAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </SectionList>
    </div>
  );
}
