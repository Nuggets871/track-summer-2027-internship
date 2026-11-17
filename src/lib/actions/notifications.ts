"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { getSmartAlerts } from "@/lib/data/notifications";

/**
 * Marks every alert currently shown in the bell as read.
 *
 * Alerts stay derived live from the opportunities; only the set of seen IDs is
 * persisted on the user. The set is replaced (never appended), so it cannot
 * grow forever and an alert that disappears then comes back is treated as new
 * again.
 */
export async function markAllAlertsRead() {
  const [{ id: userId }, alerts] = await Promise.all([requireUser(), getSmartAlerts()]);
  const ids = alerts.map((alert) => alert.id);

  await prisma.user.update({
    where: { id: userId },
    data: { readAlertIds: ids.length ? JSON.stringify(ids) : null },
  });

  revalidatePath("/", "layout");
}
