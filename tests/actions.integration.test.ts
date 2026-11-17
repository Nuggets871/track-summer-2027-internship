/**
 * Integration tests against a real (throwaway) SQLite database — created and
 * torn down entirely inside prisma/test.db, never touching dev.db. Exercises
 * the workflows called out as critical in the project brief: updating an
 * opportunity, changing its status, and the backup / CSV import-export
 * round trips.
 */
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import Papa from "papaparse";

// Server actions call revalidatePath() after every mutation, which needs a
// live Next.js request context that doesn't exist under plain Vitest — stub
// it out so the actions run exactly as they do in the app, minus that one
// framework hook.
vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
}));

const TEST_DB_PATH = path.join(process.cwd(), "prisma", "test.db");

beforeAll(() => {
  if (existsSync(TEST_DB_PATH)) rmSync(TEST_DB_PATH);
  // Apply the checked-in migrations through Prisma itself, so the harness
  // needs no external sqlite3 binary and runs exactly the SQL that ships.
  // DATABASE_URL is pointed at prisma/test.db by tests/setup-test-db.ts.
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: process.cwd(),
    env: process.env,
    stdio: ["pipe", "pipe", "pipe"],
  });
});

afterAll(async () => {
  const { prisma } = await import("@/lib/prisma");
  await prisma.$disconnect();
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const file = `${TEST_DB_PATH}${suffix}`;
    if (existsSync(file)) rmSync(file);
  }
});

describe("core opportunity workflows", () => {
  it("bootstraps every required application stage on a fresh database", async () => {
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");

    const stages = await ensureApplicationPipelineStages();

    expect(stages.map((stage) => stage.key)).toEqual([
      "SAVED",
      "PREPARING",
      "APPLIED",
      "INTERVIEW",
      "OFFER",
      "REJECTED",
      "ARCHIVED",
    ]);
  });

  it("creates an opportunity, updates it, and moves it through the pipeline", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { getActiveProfileId } = await import("@/lib/data/active-profile");
    const { updateApplication, updateApplicationStatus } = await import("@/lib/actions/applications");

    const profileId = await getActiveProfileId();
    const company = await prisma.company.create({ data: { name: "Test Co" } });
    const stageA = await prisma.pipelineStage.create({ data: { key: "TEST_SAVED", label: "Sauvegardée", order: 0, isSystem: true } });
    const stageB = await prisma.pipelineStage.create({ data: { key: "TEST_APPLIED", label: "Envoyée", order: 1, isSystem: true } });

    const application = await prisma.application.create({
      data: { profileId, title: "Integration Test Intern", companyId: company.id, statusId: stageA.id, salaryCurrency: "EUR" },
    });

    await updateApplication(application.id, { title: "Integration Test Intern (updated)", notes: "Test note" });
    const updated = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(updated.title).toBe("Integration Test Intern (updated)");
    expect(updated.notes).toBe("Test note");

    await updateApplicationStatus(application.id, stageB.id);
    const moved = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(moved.statusId).toBe(stageB.id);
  });

  it("analyzes an opportunity that has no job analysis yet, like a lead converted from Pistes", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");
    const { getActiveProfileId } = await import("@/lib/data/active-profile");
    const { reanalyzeOpportunity } = await import("@/lib/actions/job-import");

    const profileId = await getActiveProfileId();
    const stages = await ensureApplicationPipelineStages();
    const saved = stages.find((stage) => stage.key === "SAVED");
    if (!saved) throw new Error("SAVED stage missing");

    const company = await prisma.company.create({ data: { name: "Reanalyze Co" } });
    const application = await prisma.application.create({
      data: {
        profileId,
        title: "Data analyst intern",
        companyId: company.id,
        statusId: saved.id,
        applicationType: "ADVERTISED",
        // A converted lead has no jobAnalysis: notes are the only source when
        // the posting URL can't be scraped, which is what this exercises.
        notes:
          "Data analyst intern, 6 mois, Paris. Missions : construire des dashboards, des pipelines ETL et des requêtes SQL. Compétences : Python, SQL, Git. Anglais courant.",
      },
    });

    expect(await prisma.jobAnalysis.findUnique({ where: { applicationId: application.id } })).toBeNull();

    await reanalyzeOpportunity(application.id);

    const analysis = await prisma.jobAnalysis.findUniqueOrThrow({ where: { applicationId: application.id } });
    expect(typeof analysis.matchScore).toBe("number");
    expect(analysis.profileUpdatedAtSnapshot).not.toBeNull();
  });
});

describe("backup and CSV import/export", () => {
  it("exports a full JSON backup and restores it via import", async () => {
    const { exportFullBackup, importFullBackup } = await import("@/lib/actions/backup");
    const { prisma } = await import("@/lib/prisma");

    const beforeCount = await prisma.application.count();
    const json = await exportFullBackup();
    const parsed = JSON.parse(json);
    expect(Array.isArray(parsed.application)).toBe(true);
    expect(parsed.application.length).toBe(beforeCount);

    await importFullBackup(json);

    const afterCount = await prisma.application.count();
    expect(afterCount).toBe(beforeCount);
  });

  it("exports applications to CSV and re-imports them into new companies", async () => {
    const { exportApplicationsCsv, importApplicationsCsv } = await import("@/lib/actions/backup");
    const { prisma } = await import("@/lib/prisma");

    const csv = await exportApplicationsCsv();
    expect(csv).toContain("title");
    expect(csv).toContain("Integration Test Intern");

    const parsed = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true });
    // Simulate importing into a fresh workspace by renaming the company so a new one gets created.
    const rows = parsed.data.map((row) => ({ ...row, company: `${row.company} (import)` }));

    const beforeCount = await prisma.application.count();
    const imported = await importApplicationsCsv(rows);
    expect(imported).toBeGreaterThan(0);

    const afterCount = await prisma.application.count();
    expect(afterCount).toBe(beforeCount + imported);

    const importedCompany = await prisma.company.findFirst({ where: { name: { contains: "(import)" } } });
    expect(importedCompany).not.toBeNull();
  });

  it("exports a display-ready CSV for the companion Google Sheet", async () => {
    const { exportApplicationsForGoogleSheetsCsv } = await import("@/lib/actions/backup");

    const csv = await exportApplicationsForGoogleSheetsCsv();
    const parsed = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true });

    expect(parsed.meta.fields).toEqual(expect.arrayContaining([
      "ID",
      "Entreprise",
      "Poste",
      "Statut",
      "Score match",
      "Éligibilité",
      "Lien offre",
    ]));
    expect(parsed.data.some((row) => row.Poste.startsWith("Integration Test Intern"))).toBe(true);
  });
});

describe("MCP internship ingestion", () => {
  it("stages offers in the inbox, skips duplicates, rejects invalid rows, and logs the call", async () => {
    const { addInternships } = await import("@/lib/internships");
    const { prisma } = await import("@/lib/prisma");

    const offers = [
      { company: "MCP Test Co", title: "Data Intern", url: "https://jobs.example.com/data-intern?utm_source=chatgpt", country: "France", city: "Paris", source: "ChatGPT" },
      { company: "MCP Test Co", title: "Backend Intern", url: "https://jobs.example.com/backend-intern", country: "France" },
    ];

    const before = await prisma.lead.count({ where: { status: "NEW" } });
    const first = await addInternships(offers);
    expect(first.map((result) => result.status)).toEqual(["created", "created"]);
    expect(first.every((result) => result.id)).toBe(true);
    expect(await prisma.lead.count({ where: { status: "NEW" } })).toBe(before + 2);

    const stored = await prisma.lead.findFirstOrThrow({ where: { company: "MCP Test Co", role: "Data Intern" } });
    expect(stored.source).toBe("ChatGPT");
    expect(stored.country).toBe("France");
    expect(stored.city).toBe("Paris");

    // The first URL differs only by a tracking param, proving normalization;
    // nothing is added on a second identical run.
    const second = await addInternships(offers);
    expect(second.map((result) => result.status)).toEqual(["skipped", "skipped"]);
    expect(await prisma.lead.count({ where: { status: "NEW" } })).toBe(before + 2);

    // Two identical rows inside one call: first created, second skipped.
    const batch = await addInternships([
      { company: "MCP Batch Co", title: "Role", url: "https://jobs.example.com/batch" },
      { company: "MCP Batch Co", title: "Role", url: "https://jobs.example.com/batch/" },
    ]);
    expect(batch.map((result) => result.status)).toEqual(["created", "skipped"]);

    // One bad row must not block the valid ones: each gets its own verdict.
    const mixed = await addInternships([
      { company: "", title: "No company", url: "https://jobs.example.com/x" },
      { company: "MCP Test Co", title: "Bad URL", url: "not-a-url" },
      { company: "MCP Test Co", title: "Sane", url: "https://jobs.example.com/sane" },
    ]);
    expect(mixed.map((result) => result.status)).toEqual(["rejected", "rejected", "created"]);
    expect(mixed[0].reason).toBeTruthy();
    expect(mixed[1].reason).toBeTruthy();

    const logged = await prisma.mcpActivity.findFirst({ where: { tool: "addInternships" }, orderBy: { createdAt: "desc" } });
    expect(logged).not.toBeNull();
    expect(logged?.created).toBeGreaterThanOrEqual(1);
  });

  it("lists staged offers with their inbox status", async () => {
    const { listInternships } = await import("@/lib/internships");

    const all = await listInternships({ query: "MCP Test Co" });
    expect(all.length).toBeGreaterThan(0);
    expect(all[0]).toMatchObject({ company: "MCP Test Co", status: "À trier", kind: "ADVERTISED" });
    expect(typeof all[0].id).toBe("string");
    expect(all[0].url).toContain("jobs.example.com");
  });

  it("stages spontaneous targets with their own fields and dedupes them separately", async () => {
    const { addSpontaneousTargets } = await import("@/lib/spontaneous-targets");
    const { listInternships } = await import("@/lib/internships");
    const { prisma } = await import("@/lib/prisma");

    const first = await addSpontaneousTargets([
      { company: "Spont Co", targetRole: "Data analyst", country: "France", city: "Lyon", channel: "linkedin", contactName: "Ada", contactValue: "https://linkedin.com/in/ada", notes: "Équipe data en croissance" },
      { company: "Spont Co", targetRole: "Data analyst" },
      { company: "", targetRole: "Data analyst" },
      { company: "Spont Co", targetRole: "Product manager", channel: "carrier-pigeon" },
    ]);
    expect(first.map((result) => result.status)).toEqual(["created", "skipped", "rejected", "rejected"]);

    const stored = await prisma.lead.findFirstOrThrow({ where: { company: "Spont Co", role: "Data analyst" } });
    expect(stored.kind).toBe("SPONTANEOUS");
    expect(stored.channel).toBe("LINKEDIN");
    expect(stored.contactName).toBe("Ada");
    expect(stored.note).toBe("Équipe data en croissance");

    // Same company+role is deduped against the existing target; another role at
    // the same company is still allowed.
    const again = await addSpontaneousTargets([
      { company: "Spont Co", targetRole: "Data analyst" },
      { company: "Spont Co", targetRole: "Analytics engineer" },
    ]);
    expect(again.map((result) => result.status)).toEqual(["skipped", "created"]);

    // The two kinds are listed independently.
    const spontaneous = await listInternships({ kind: "SPONTANEOUS" });
    expect(spontaneous.every((row) => row.kind === "SPONTANEOUS")).toBe(true);
    expect(spontaneous.some((row) => row.company === "Spont Co")).toBe(true);

    const advertised = await listInternships({ kind: "ADVERTISED" });
    expect(advertised.every((row) => row.kind === "ADVERTISED")).toBe(true);

    const logged = await prisma.mcpActivity.findFirst({ where: { tool: "addSpontaneousTargets" }, orderBy: { createdAt: "desc" } });
    expect(logged?.created).toBeGreaterThanOrEqual(1);
  });
});

describe("multiple candidate profiles", () => {
  it("creates a profile, switches to it, and keeps every workspace isolated", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { getActiveProfileId } = await import("@/lib/data/active-profile");
    const { getProfile } = await import("@/lib/data/profile");
    const { getOpportunities } = await import("@/lib/data/applications");
    const { createProfile, deleteProfile, switchProfile } = await import("@/lib/actions/profiles");
    const { ensureApplicationPipelineStages } = await import("@/lib/data/pipeline-stages");

    const originalProfileId = await getActiveProfileId();
    const originalApps = (await getOpportunities()).map((application) => application.id);

    const created = await createProfile({ name: "Isolation test", duplicateCurrent: false });
    expect(await getActiveProfileId()).toBe(created.id);
    expect((await getProfile()).name).toBe("Isolation test");

    const stages = await ensureApplicationPipelineStages();
    const saved = stages.find((stage) => stage.key === "SAVED");
    if (!saved) throw new Error("SAVED stage missing");
    const company = await prisma.company.create({ data: { name: "Isolated Co" } });
    await prisma.application.create({
      data: { profileId: created.id, title: "Isolated intern", companyId: company.id, statusId: saved.id },
    });

    const isolated = await getOpportunities();
    expect(isolated).toHaveLength(1);
    expect(isolated[0].title).toBe("Isolated intern");

    await switchProfile(originalProfileId);
    expect((await getOpportunities()).map((application) => application.id)).toEqual(originalApps);

    await deleteProfile(created.id);
    expect(await prisma.profile.findUnique({ where: { id: created.id } })).toBeNull();
    expect(await prisma.application.count({ where: { profileId: created.id } })).toBe(0);
  });

  it("copies the candidate dossier (but not opportunities) when duplicating a profile", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { getActiveProfileId } = await import("@/lib/data/active-profile");
    const { getProfile } = await import("@/lib/data/profile");
    const { getOpportunities } = await import("@/lib/data/applications");
    const { createProfile, deleteProfile, switchProfile } = await import("@/lib/actions/profiles");

    const sourceId = await getActiveProfileId();
    const source = await getProfile();
    await prisma.profile.update({ where: { id: sourceId }, data: { skills: JSON.stringify(["Excel", "SQL"]) } });

    const created = await createProfile({ name: "Copy test", duplicateCurrent: true });
    const copy = await getProfile();
    expect(copy.name).toBe("Copy test");
    expect(copy.skills).toEqual(["Excel", "SQL"]);
    expect(copy.firstName).toBe(source.firstName);
    expect(await getOpportunities()).toHaveLength(0);

    await switchProfile(sourceId);
    await deleteProfile(created.id);
  });
});

describe("profile safety", () => {
  it("refuses to delete the last remaining profile", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { deleteProfile } = await import("@/lib/actions/profiles");

    const profiles = await prisma.profile.findMany({ select: { id: true } });
    for (const profile of profiles.slice(1)) await deleteProfile(profile.id);

    const remaining = await prisma.profile.findMany({ select: { id: true } });
    expect(remaining).toHaveLength(1);
    await expect(deleteProfile(remaining[0].id)).rejects.toThrow("dernier profil");
  });
});
