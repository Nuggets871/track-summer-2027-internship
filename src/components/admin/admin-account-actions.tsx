"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Ban,
  CheckCheck,
  CheckCircle2,
  KeyRound,
  LogOut,
  MoreHorizontal,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCog,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EditAccountDialog } from "@/components/admin/edit-account-dialog";
import {
  binAccount,
  closeAccountSessions,
  purgeBinAccount,
  resetAccountPassword,
  restoreAccount,
  resumeAccount,
  setAdminFlag,
  suspendAccount,
  verifyAccountEmail,
} from "@/lib/actions/admin";
import type { AdminAccount } from "@/lib/data/admin";
import { Hint } from "@/components/ui/tooltip";

/**
 * The buttons on one account row.
 *
 * Each one runs a server action, which re-checks the administrator itself:
 * this component decides nothing about who may act, it only offers the
 * actions that make sense in the account's current state.
 *
 * Whatever the page's filter is, the URL stays as it is: the action
 * revalidates the page alone (see src/lib/actions/admin.ts), and this
 * refresh brings the new state back without moving the administrator away
 * from the list they were reading.
 */
export function AdminAccountActions({ account, isSelf }: { account: AdminAccount; isSelf: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [resetOpen, setResetOpen] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const run = async (
    fn: () => Promise<{ ok: boolean; message?: string; error?: string }>,
    confirmation?: { message: string; confirmLabel: string },
  ) => {
    if (confirmation && !(await confirm(confirmation))) return;
    startTransition(async () => {
      try {
        const result = await fn();
        if (result.ok) {
          toast.success(result.message ?? "Fait.");
          router.refresh();
        } else {
          toast.error(result.error ?? "Action refusée.");
        }
      } catch {
        toast.error("Action impossible. Recharge la page et réessaie.");
      }
    });
  };

  if (account.state === "bin") {
    // Whether the erasure is allowed is the server's call (the action refuses
    // a purge before its date); here the button only carries the count down.
    const purgeAt = account.purgeAt;
    const canPurge = purgeAt !== null && purgeAt.getTime() <= new Date().getTime();
    const title = purgeAt
      ? canPurge
        ? `Effacement possible depuis le ${purgeAt.toLocaleDateString("fr-FR")}`
        : `Effacement possible le ${purgeAt.toLocaleDateString("fr-FR")}`
      : undefined;
    return (
      <div className="flex items-center justify-end gap-1">
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => restoreAccount(account.id))}>
          <RotateCcw className="size-3.5" /> Restaurer
        </Button>
        <Hint label={title}>
        {/* A disabled button gets no pointer events: the span carries the hover. */}
        <span className="inline-flex">
        <Button
          size="sm"
          variant="destructive"
          disabled={pending || !canPurge}
          onClick={() =>
            run(() => purgeBinAccount(account.id), {
              message: `Effacer définitivement ${account.email} et toutes ses données ?`,
              confirmLabel: "Effacer",
            })
          }
        >
          <Trash2 className="size-3.5" /> Effacer
        </Button>
        </span>
        </Hint>
        {confirmDialog}
      </div>
    );
  }

  const emailVerified = Boolean(account.emailVerifiedAt);

  return (
    <div className="flex items-center justify-end gap-1">
      <EditAccountDialog account={account} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={`Actions sur ${account.email}`} disabled={pending}>
            <MoreHorizontal className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="truncate text-[11px] font-normal text-muted-foreground">{account.email}</DropdownMenuLabel>
          {account.state === "suspended" ? (
            <DropdownMenuItem onSelect={() => run(() => resumeAccount(account.id))}>
              <CheckCircle2 className="size-4" /> Réactiver
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              disabled={isSelf}
              onSelect={() =>
                run(() => suspendAccount(account.id), {
                  message: `Suspendre ${account.email} ? Ses sessions seront fermées.`,
                  confirmLabel: "Suspendre",
                })
              }
            >
              <Ban className="size-4" /> Suspendre
            </DropdownMenuItem>
          )}

          {!emailVerified && (
            <DropdownMenuItem onSelect={() => run(() => verifyAccountEmail(account.id))}>
              <CheckCheck className="size-4" /> Marquer l&apos;adresse vérifiée
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={() => setResetOpen(true)}>
            <KeyRound className="size-4" /> Poser un mot de passe
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={isSelf || account.counts.activeSessions === 0}
            onSelect={() =>
              run(() => closeAccountSessions(account.id), {
                message: `Fermer les ${account.counts.activeSessions} session(s) de ${account.email} ?`,
                confirmLabel: "Fermer les sessions",
              })
            }
          >
            <LogOut className="size-4" /> Fermer les sessions
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {!isSelf && (
            <DropdownMenuItem
              onSelect={() =>
                run(
                  () => setAdminFlag({ userId: account.id, isAdmin: !account.isAdmin }),
                  account.isAdmin
                    ? { message: `Retirer les droits d'administrateur à ${account.email} ?`, confirmLabel: "Retirer admin" }
                    : undefined,
                )
              }
            >
              {account.isAdmin ? <ShieldOff className="size-4" /> : <ShieldCheck className="size-4" />}
              {account.isAdmin ? "Retirer admin" : "Nommer admin"}
            </DropdownMenuItem>
          )}
          {!isSelf && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() =>
                run(() => binAccount(account.id), {
                  message: `Mettre ${account.email} dans la corbeille ? Le compte garde ses données 30 jours.`,
                  confirmLabel: "Mettre dans la corbeille",
                })
              }
            >
              <Trash2 className="size-4" /> Mettre dans la corbeille
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ResetPasswordDialog
        account={account}
        open={resetOpen}
        onOpenChange={setResetOpen}
        onDone={() => router.refresh()}
      />
      {confirmDialog}
    </div>
  );
}

/** A temporary password, read out to the person. The administrator sees what
 * they typed, so the value they hand over is the one that was stored. */
function ResetPasswordDialog({
  account,
  open,
  onOpenChange,
  onDone,
}: {
  account: AdminAccount;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [pending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      try {
        const result = await resetAccountPassword({ userId: account.id, password });
        if (result.ok) {
          toast.success(result.message);
          setPassword("");
          onOpenChange(false);
          onDone();
        } else {
          toast.error(result.error);
        }
      } catch {
        toast.error("Réinitialisation impossible.");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Poser un mot de passe</DialogTitle>
          <DialogDescription>
            Pour {account.email}. Pour quelqu&apos;un qui ne reçoit pas le mail de réinitialisation. Ses sessions ouvertes sont fermées et rien n&apos;est
            écrit dans le journal, sauf le fait de l&apos;action.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-1.5 pb-1">
            <Label htmlFor={`reset-${account.id}`}>Mot de passe temporaire</Label>
            <div className="flex items-center gap-2">
              <Input
                id={`reset-${account.id}`}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && password.length >= 8) submit();
                }}
                autoFocus
                autoComplete="new-password"
                spellCheck={false}
                className="h-9 font-mono text-[13px]"
                placeholder="8 caractères au minimum"
              />
              <Button type="button" size="sm" variant="outline" onClick={() => setPassword(randomPassword())}>
                <UserCog className="size-3.5" /> Générer
              </Button>
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={pending || password.length < 8}>
            Poser ce mot de passe
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Readable and typeable: four words of letters and digits, no look-alike
 * characters, long enough for the 8-character rule. */
function randomPassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => alphabet[value % alphabet.length])
    .join("")
    .replace(/(.{4})(?=.)/g, "$1-");
}

/** The state badge, in the app's own vocabulary. */
export function AccountStateBadge({ state, purgeAt, now }: { state: AdminAccount["state"]; purgeAt: Date | null; now: Date }) {
  if (state === "bin") {
    const daysLeft = purgeAt ? Math.max(0, Math.ceil((purgeAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))) : null;
    return (
      <Hint label={purgeAt && `Effacement le ${purgeAt.toLocaleDateString("fr-FR")}`}>
        <Badge variant="warning">Corbeille{daysLeft !== null ? ` · ${daysLeft} j` : ""}</Badge>
      </Hint>
    );
  }
  if (state === "suspended") return <Badge variant="danger">Suspendu</Badge>;
  return <Badge variant="success">Actif</Badge>;
}
