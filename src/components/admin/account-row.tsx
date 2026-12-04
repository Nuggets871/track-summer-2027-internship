import { UserCog } from "lucide-react";
import { TableCell, TableRow } from "@/components/ui/table";
import { AccountStateBadge, AdminAccountActions } from "@/components/admin/admin-account-actions";
import type { AdminAccount } from "@/lib/data/admin";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

/** "Aujourd'hui", "Hier", "Il y a 3 j", or the date once it is old enough
 * that the day count stops meaning anything. */
function since(value: Date | null, now: Date): string {
  if (!value) return "Jamais";
  const days = Math.floor((now.getTime() - value.getTime()) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  if (days < 30) return `Il y a ${days} j`;
  return dateFormat.format(value);
}

/**
 * One line of the accounts table.
 *
 * Server side on purpose: the row is drawn once, and only the buttons that
 * act on it (AdminAccountActions) cross to the browser.
 *
 * The name column stays pinned to the left when the table scrolls sideways on
 * a phone: whoever you are looking at stays in sight while you read the rest.
 */
export function AccountRow({ account, isSelf, now }: { account: AdminAccount; isSelf: boolean; now: Date }) {
  const name = account.name.trim();
  return (
    <TableRow className="group">
      <TableCell className="sticky left-0 z-[1] w-[200px] max-w-[200px] whitespace-normal bg-surface pl-4 transition-colors group-hover:bg-surface-hover">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium">
            <span className={name ? "truncate" : "truncate italic text-muted-foreground"}>{name || "Sans nom"}</span>
            {account.isAdmin && <UserCog className="size-3.5 shrink-0 text-primary" aria-label="Administrateur" />}
            {isSelf && <span className="shrink-0 rounded-full bg-surface-muted px-1.5 text-[11px] font-normal text-muted-foreground">vous</span>}
          </span>
          <span className="truncate text-[12px] text-muted-foreground">{account.email}</span>
        </div>
      </TableCell>
      <TableCell>
        <AccountStateBadge state={account.state} purgeAt={account.purgeAt} now={now} />
      </TableCell>
      <TableCell className="text-[12px] text-muted-foreground">
        {account.emailVerifiedAt ? "Vérifiée" : <span className="text-warning-foreground">Non vérifiée</span>}
      </TableCell>
      <TableCell className="text-[12px] tabular-nums text-muted-foreground">{since(account.lastSeenAt, now)}</TableCell>
      <TableCell className="text-[12px] tabular-nums text-muted-foreground">
        {account.counts.applications} candidature{account.counts.applications > 1 ? "s" : ""}
        <span className="text-subtle-foreground"> · </span>
        {account.counts.documents} doc.
      </TableCell>
      <TableCell className="text-[12px] tabular-nums text-muted-foreground">{account.counts.activeSessions}</TableCell>
      <TableCell className="text-[12px] tabular-nums text-muted-foreground">{dateFormat.format(account.createdAt)}</TableCell>
      <TableCell className="text-right">
        <AdminAccountActions account={account} isSelf={isSelf} />
      </TableCell>
    </TableRow>
  );
}
