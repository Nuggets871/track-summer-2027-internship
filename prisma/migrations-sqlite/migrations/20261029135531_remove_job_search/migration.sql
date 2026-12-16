/*
  Warnings:

  - You are about to drop the `DiscoveredJob` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ProviderUsage` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `SearchQueryCache` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "DiscoveredJob";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ProviderUsage";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "SearchQueryCache";
PRAGMA foreign_keys=on;
