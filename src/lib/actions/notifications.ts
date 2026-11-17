"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getActiveProfileId } from "@/lib/data/active-profile";
import { getSmartAlerts } from "@/lib/data/notifications";

/**
 * Marks every alert currently shown in the bell as read.
 *
 * Alerts stay derived live from the opportunities; only the set of seen IDs is
 * persisted on the active profile. The set is replaced (never appended), so it
 * cannot grow forever and an alert that disappears then comes back is treated
 * as new again.
 */
export async function markAllAlertsRead() {
  const [profileId, alerts] = await Promise.all([getActiveProfileId(), getSmartAlerts()]);
  const ids = alerts.map((alert) => alert.id);

  await prisma.profile.update({
    where: { id: profileId },
    data: { readAlertIds: ids.length ? JSON.stringify(ids) : null },
  });

  revalidatePath("/", "layout");
}
