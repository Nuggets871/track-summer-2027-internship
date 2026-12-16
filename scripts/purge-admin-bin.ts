/**
 * Erases the accounts whose 30 days in the admin bin are over.
 *
 * The admin screen runs the same sweep whenever an administrator opens it, so
 * this script is the safety net for a quiet period: put it on a daily cron on
 * the VPS and the bin empties even if nobody looks.
 *
 *   npx tsx scripts/purge-admin-bin.ts            # do it
 *   npx tsx scripts/purge-admin-bin.ts --dry-run  # only say what would go
 *
 * It writes no AdminAction row (there is no administrator behind a cron), so
 * the journal stays a record of human decisions; the deletion itself is
 * reported on stdout.
 */
import { PrismaClient } from "@prisma/client";

const BIN_DAYS = 30;

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const prisma = new PrismaClient();
  try {
    const cutoff = new Date(Date.now() - BIN_DAYS * 24 * 60 * 60 * 1000);
    const expired = await prisma.user.findMany({
      where: { adminDeletedAt: { not: null, lte: cutoff } },
      select: { id: true, email: true, adminDeletedAt: true },
    });

    if (expired.length === 0) {
      console.log("Corbeille d'administration : rien à effacer.");
      return;
    }

    for (const account of expired) {
      if (dryRun) {
        console.log(`[à effacer] ${account.email} (dans la corbeille depuis le ${account.adminDeletedAt?.toLocaleDateString("fr-FR")})`);
        continue;
      }
      await prisma.$transaction([
        prisma.adminAction.updateMany({ where: { targetUserId: account.id }, data: { targetUserId: null } }),
        prisma.session.deleteMany({ where: { userId: account.id } }),
        prisma.authToken.deleteMany({ where: { userId: account.id } }),
        prisma.user.delete({ where: { id: account.id } }),
      ]);
      console.log(`[effacé] ${account.email}`);
    }
    console.log(`${expired.length} compte(s) ${dryRun ? "à effacer" : "effacé(s)"}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
