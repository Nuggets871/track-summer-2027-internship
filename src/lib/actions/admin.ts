"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ForbiddenError, requireAdminForAction } from "@/lib/auth/dal";
import { hashPassword } from "@/lib/auth/password";
import { ADMIN_BIN_DAYS } from "@/lib/data/admin";

/**
 * The actions of the admin screen.
 *
 * Every one of them starts with requireAdminForAction(), which re-reads the
 * caller's row from the database: a demoted or suspended administrator cannot
 * keep acting with a page that loaded while they still had the flag. Each also
 * writes an AdminAction row, so the screen can show what happened and to whom.
 */

export type AdminResult = { ok: true; message: string } | { ok: false; error: string };

const idSchema = z.string().min(1).max(64);

/** Refuses an action on an account that does not exist, in the bin, or on
 * oneself where it would lock the administrator out of their own screen. */
async function targetAccount(targetId: string, adminId: string, { allowSelf = false } = {}) {
  if (!allowSelf && targetId === adminId) {
    throw new ForbiddenError();
  }
  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, email: true, isAdmin: true, adminDeletedAt: true },
  });
  if (!target) throw new ForbiddenError();
  return target;
}

/**
 * Writes the journal entry and refreshes the screen.
 *
 * "page", not "layout": the default of revalidatePath would drop the router's
 * whole cache, and the page comes back without its search parameter, which is
 * to say with the filter cleared. Refreshing the page alone keeps the URL the
 * administrator is looking at (suspendus, corbeille, a search term) intact.
 */
async function log(adminId: string, targetId: string | null, targetEmail: string, action: string, detail?: string) {
  await prisma.adminAction.create({ data: { adminId, targetUserId: targetId, targetEmail, action, detail } });
  revalidatePath("/admin", "page");
}

export async function suspendAccount(input: string): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const targetId = idSchema.parse(input);
  const target = await targetAccount(targetId, admin.id);

  // Suspending closes the door now, not at the next page load: every open
  // session for that account is deleted in the same transaction.
  await prisma.$transaction([
    prisma.user.update({ where: { id: targetId }, data: { suspendedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId: targetId } }),
  ]);
  await log(admin.id, targetId, target.email, "SUSPEND", "Compte suspendu, sessions fermées");
  return { ok: true, message: `${target.email} est suspendu.` };
}

export async function resumeAccount(input: string): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const targetId = idSchema.parse(input);
  const target = await targetAccount(targetId, admin.id, { allowSelf: true });

  await prisma.user.update({ where: { id: targetId }, data: { suspendedAt: null } });
  await log(admin.id, targetId, target.email, "RESUME", "Suspension levée");
  return { ok: true, message: `${target.email} peut se reconnecter.` };
}

/**
 * Moves the account to the bin: it keeps everything for 30 days, and signing
 * in brings it back. Deleting for good is a separate, older function
 * (purgeBinAccount) that only runs once the delay is over.
 */
export async function binAccount(input: string): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const targetId = idSchema.parse(input);
  const target = await targetAccount(targetId, admin.id);
  if (target.adminDeletedAt) return { ok: false, error: "Ce compte est déjà dans la corbeille." };

  await prisma.$transaction([
    prisma.user.update({ where: { id: targetId }, data: { adminDeletedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId: targetId } }),
  ]);
  await log(admin.id, targetId, target.email, "BIN", `Compte dans la corbeille pour ${ADMIN_BIN_DAYS} jours`);
  return { ok: true, message: `${target.email} est dans la corbeille pour ${ADMIN_BIN_DAYS} jours.` };
}

export async function restoreAccount(input: string): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const targetId = idSchema.parse(input);
  const target = await targetAccount(targetId, admin.id, { allowSelf: true });

  await prisma.user.update({ where: { id: targetId }, data: { adminDeletedAt: null } });
  await log(admin.id, targetId, target.email, "RESTORE", "Compte restauré depuis la corbeille");
  return { ok: true, message: `${target.email} est restauré.` };
}

/**
 * Erases an account and everything attached to it, for good.
 *
 * Only once its 30 days in the bin are over, so a mistaken click cannot take
 * a real account with it. The relations cascade from User, so this removes
 * the CV text, opportunities, documents and sessions in one statement.
 */
export async function purgeBinAccount(input: string): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const targetId = idSchema.parse(input);
  if (targetId === admin.id) throw new ForbiddenError();

  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, email: true, adminDeletedAt: true } });
  const deadline = target?.adminDeletedAt ? target.adminDeletedAt.getTime() + ADMIN_BIN_DAYS * 24 * 60 * 60 * 1000 : null;
  if (!target || deadline === null || deadline > Date.now()) {
    return { ok: false, error: "Ce compte n'est pas encore éligible à l'effacement définitif." };
  }

  // The rows that point at the account go first, in one transaction with
  // the account itself, so no rule about a referenced row can refuse it.
  await prisma.$transaction([
    prisma.adminAction.updateMany({ where: { targetUserId: targetId }, data: { targetUserId: null } }),
    prisma.session.deleteMany({ where: { userId: targetId } }),
    prisma.authToken.deleteMany({ where: { userId: targetId } }),
    prisma.user.delete({ where: { id: targetId } }),
  ]);
  // The account is gone, so the journal keeps its address only: pointing at
  // the id would fail the foreign key the moment the row is written.
  await log(admin.id, null, target.email, "PURGE", "Effacé définitivement après 30 jours");
  return { ok: true, message: `${target.email} a été effacé.` };
}

/** Gives or takes the administrator flag. The screen never changes its own:
 * that keeps at least one admin able to undo a mistake. */
export async function setAdminFlag(input: { userId: string; isAdmin: boolean }): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const parsed = z.object({ userId: idSchema, isAdmin: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Demande invalide." };

  const target = await targetAccount(parsed.data.userId, admin.id);
  if (target.adminDeletedAt) return { ok: false, error: "Restaurez le compte avant de changer son rôle." };

  await prisma.user.update({ where: { id: target.id }, data: { isAdmin: parsed.data.isAdmin } });
  await log(admin.id, target.id, target.email, parsed.data.isAdmin ? "PROMOTE" : "DEMOTE", parsed.data.isAdmin ? "Promu administrateur" : "Retiré des administrateurs");
  return { ok: true, message: parsed.data.isAdmin ? `${target.email} est administrateur.` : `${target.email} n'est plus administrateur.` };
}

/** Corrects the name or the address of an account. The address is what the
 * person signs in with, so the change is logged with both values. */
export async function updateAccountIdentity(input: { userId: string; name: string; email: string }): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const parsed = z
    .object({ userId: idSchema, name: z.string().trim().max(120), email: z.string().trim().toLowerCase().email("Adresse invalide.") })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Demande invalide." };

  const target = await targetAccount(parsed.data.userId, admin.id, { allowSelf: true });
  if (target.adminDeletedAt) return { ok: false, error: "Restaurez le compte avant de le modifier." };

  const taken = await prisma.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } });
  if (taken && taken.id !== target.id) return { ok: false, error: "Cette adresse est déjà utilisée." };

  await prisma.user.update({ where: { id: target.id }, data: { name: parsed.data.name, email: parsed.data.email } });
  const detail = target.email !== parsed.data.email ? `${target.email} -> ${parsed.data.email}` : "Nom modifié";
  await log(admin.id, target.id, parsed.data.email, "RENAME", detail);
  return { ok: true, message: "Compte mis à jour." };
}

/**
 * Marks the address as verified.
 *
 * The usual case is a real address that never received the message (spam, a
 * typo corrected just after sign-up). This is an affirmation by the
 * administrator, not a proof: the journal says who took it on.
 */
export async function verifyAccountEmail(input: string): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const targetId = idSchema.parse(input);
  const target = await targetAccount(targetId, admin.id, { allowSelf: true });
  if (target.adminDeletedAt) return { ok: false, error: "Restaurez le compte avant de le modifier." };

  const row = await prisma.user.findUnique({ where: { id: targetId }, select: { emailVerifiedAt: true } });
  if (row?.emailVerifiedAt) return { ok: false, error: "Cette adresse est déjà vérifiée." };

  await prisma.user.update({ where: { id: targetId }, data: { emailVerifiedAt: new Date() } });
  await log(admin.id, targetId, target.email, "EMAIL_VERIFIED", "Vérifiée par un administrateur");
  return { ok: true, message: `${target.email} est vérifiée.` };
}

/**
 * Signs the account out everywhere, without closing it.
 *
 * The remedy for a session someone left open on a shared machine, or for
 * "it still shows the old address" after a correction: the next sign-in
 * starts from a clean session.
 */
export async function closeAccountSessions(input: string): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const targetId = idSchema.parse(input);
  if (targetId === admin.id) throw new ForbiddenError();
  const target = await targetAccount(targetId, admin.id);

  const { count } = await prisma.session.deleteMany({ where: { userId: targetId } });
  if (count === 0) return { ok: false, error: "Ce compte n'avait aucune session ouverte." };
  await log(admin.id, targetId, target.email, "SESSIONS_CLOSED", `${count} session${count > 1 ? "s" : ""} fermée${count > 1 ? "s" : ""}`);
  return { ok: true, message: `${count} session${count > 1 ? "s" : ""} fermée${count > 1 ? "s" : ""} pour ${target.email}.` };
}

/**
 * Sets a temporary password, for someone who lost theirs and never got the
 * reset mail.
 *
 * The account gets a password the administrator reads out once, its other
 * sessions are closed, and nothing about it is written in the journal beyond
 * the fact that it happened: a password has no place in a log.
 */
export async function resetAccountPassword(input: { userId: string; password: string }): Promise<AdminResult> {
  const admin = await requireAdminForAction();
  const parsed = z.object({ userId: idSchema, password: z.string().min(8, "8 caractères au minimum.").max(200) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Demande invalide." };

  const target = await targetAccount(parsed.data.userId, admin.id, { allowSelf: true });
  if (target.adminDeletedAt) return { ok: false, error: "Restaurez le compte avant de le modifier." };

  await prisma.$transaction([
    prisma.user.update({ where: { id: target.id }, data: { passwordHash: await hashPassword(parsed.data.password) } }),
    prisma.session.deleteMany({ where: { userId: target.id } }),
    prisma.authToken.deleteMany({ where: { userId: target.id, kind: { in: ["VERIFY_EMAIL", "RESET_PASSWORD"] } } }),
  ]);
  await log(admin.id, target.id, target.email, "PASSWORD_RESET", "Mot de passe temporaire posé, sessions fermées");
  return { ok: true, message: `Mot de passe temporaire posé pour ${target.email}.` };
}
