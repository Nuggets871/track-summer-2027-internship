"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUserForAction } from "@/lib/auth/dal";
import { currentRequestUser } from "@/lib/auth/request-user";
import { logActivity } from "@/lib/data/activity";
import { ChangeConflictError, undoChange } from "@/lib/mcp/change-log";

export type UndoResult = { undone: number; conflicts: string[]; errors: string[] };

/**
 * Undoes assistant changes from Agent IA > Historique, newest first so a row
 * changed twice comes back to its first state. A change whose row moved on
 * since is left alone unless `force`, and reported as a conflict.
 */
export async function undoMcpChanges(changeIds: string[], force = false): Promise<UndoResult> {
  // The owner reviews what an assistant did: an assistant never undoes it.
  if (currentRequestUser()?.mcpConnection) throw new Error("Seul le propriétaire du compte peut annuler une modification.");
  const { id: userId } = await requireUserForAction();
  const ids = [...new Set(changeIds)].slice(0, 500);
  const changes = await prisma.mcpChange.findMany({
    where: { id: { in: ids }, userId, revertedAt: null },
    orderBy: { createdAt: "desc" },
  });

  const result: UndoResult = { undone: 0, conflicts: [], errors: [] };
  const touchedApplications = new Set<string>();
  for (const change of changes) {
    try {
      const { applicationId } = await undoChange(change, userId, force);
      await prisma.mcpChange.update({ where: { id: change.id }, data: { revertedAt: new Date() } });
      result.undone += 1;
      if (applicationId) {
        const stillOwned = await prisma.application.findFirst({ where: { id: applicationId, userId }, select: { id: true } });
        if (stillOwned) {
          await logActivity(applicationId, "NOTE", `Modification de ${change.connectionName ?? "l'assistant"} annulée : ${change.label}`);
          touchedApplications.add(applicationId);
        }
      }
    } catch (error) {
      if (error instanceof ChangeConflictError) result.conflicts.push(error.message);
      else result.errors.push(`${change.label} : ${error instanceof Error ? error.message : "erreur inconnue"}`);
    }
  }

  revalidatePath("/", "layout");
  for (const applicationId of touchedApplications) revalidatePath(`/opportunities/${applicationId}`);
  return result;
}
