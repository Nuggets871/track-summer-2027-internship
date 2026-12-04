"use server";

import { requireAdminForAction } from "@/lib/auth/dal";
import { accountsToCsv } from "@/lib/admin-filter";
import { getAdminOverview } from "@/lib/data/admin";

/** The accounts as CSV. The guard is the same one the screen answers to: the
 * export reveals exactly what a non-admin can never see. */
export async function exportAccountsCsv(): Promise<string> {
  await requireAdminForAction();
  const { accounts } = await getAdminOverview();
  return accountsToCsv(accounts);
}
