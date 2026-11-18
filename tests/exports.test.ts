/**
 * Exports, against a real database.
 *
 * A PDF that opens and an Excel file with the right sheets is what "it works"
 * means here: the files are meant to be handed to someone else.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import zlib from "node:zlib";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "sc_session" && globalThis.__testSession ? { name, value: globalThis.__testSession } : undefined,
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers({ "x-forwarded-for": "127.0.0.1" }),
}));

const TEST_DB_PATH = path.join(process.cwd(), "prisma", "test.db");

beforeAll(() => {
  if (existsSync(TEST_DB_PATH)) rmSync(TEST_DB_PATH);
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

/** Reads the text operators of a one-page PDF back, to prove the content. */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await PDFDocument.load(bytes);
  const contents = pdf.getPage(0).node.Contents() as unknown as { asArray?: () => unknown[] } | undefined;
  const refs = (contents?.asArray ? contents.asArray() : [contents]) as unknown[];
  let stream = "";
  for (const ref of refs) {
    const looked = pdf.context.lookup(ref as never) as unknown as { contents?: Uint8Array } | undefined;
    if (!looked?.contents) continue;
    try {
      stream += Buffer.from(zlib.inflateSync(Buffer.from(looked.contents))).toString("latin1");
    } catch {
      stream += Buffer.from(looked.contents).toString("latin1");
    }
  }
  return [...stream.matchAll(/<([0-9A-F]+)>\s*Tj/g)].map((match) => Buffer.from(match[1], "hex").toString("latin1")).join(" | ");
}

async function seed() {
  const { prisma } = await import("@/lib/prisma");
  const { signInAs } = await import("./session-harness");
  const user = await prisma.user.create({
    data: {
      email: "export@example.com",
      name: "Export Test",
      passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==",
    },
  });
  const stages = await prisma.pipelineStage.findMany();
  const saved = stages.find((stage) => stage.key === "SAVED");
  if (!saved) throw new Error("SAVED stage missing");
  const company = await prisma.company.create({ data: { name: "Export Co" } });
  await prisma.application.create({
    data: {
      userId: user.id,
      title: "Stage export",
      companyId: company.id,
      statusId: saved.id,
      appliedAt: new Date("2026-03-02T10:00:00Z"),
      nextAction: "Relancer",
      nextActionDate: new Date("2026-03-09T10:00:00Z"),
    },
  });
  await signInAs(user.id);
  return user;
}

describe("exports", () => {
  it("builds a one-page summary PDF naming the applications", async () => {
    await seed();
    const { buildApplicationsSummaryPdf } = await import("@/lib/exports/pdf");

    const bytes = await buildApplicationsSummaryPdf();
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);

    const text = await pdfText(bytes);
    expect(text).toContain("Récapitulatif de recherche");
    expect(text).toContain("Export Co");
    expect(text).toContain("Stage export");
    expect(text).toContain("02/03/2026");
  });

  it("builds a week plan listing the days", async () => {
    const { buildWeekPlanPdf } = await import("@/lib/exports/pdf");
    const bytes = await buildWeekPlanPdf(new Date("2026-03-04T12:00:00Z"));
    const text = await pdfText(bytes);

    expect(text).toContain("Planning de la semaine");
    expect(text).toContain("Lundi");
    expect(text).toContain("Dimanche");
  });

  it("builds a workbook with the log and the monthly summary", async () => {
    const { buildApplicationsWorkbook } = await import("@/lib/exports/excel");
    const ExcelJS = (await import("exceljs")).default;

    const buffer = await buildApplicationsWorkbook();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    const names = workbook.worksheets.map((sheet) => sheet.name);
    expect(names).toEqual(["Candidatures", "Par mois"]);

    const log = workbook.getWorksheet("Candidatures");
    expect(log?.getRow(1).getCell(1).value).toBe("Entreprise");
    expect(log?.rowCount).toBe(2);
    expect(log?.getRow(2).getCell(1).value).toBe("Export Co");
  });

  it("never exports another account's applications", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { signInAs } = await import("./session-harness");
    const { buildApplicationsSummaryPdf } = await import("@/lib/exports/pdf");

    const other = await prisma.user.create({
      data: { email: "export-other@example.com", name: "Other", passwordHash: "scrypt$16384$8$1$c2FsdA==$aGFzaA==" },
    });
    await signInAs(other.id);

    const text = await pdfText(await buildApplicationsSummaryPdf());
    expect(text).not.toContain("Export Co");
    expect(text).toContain("Aucune candidature");
  });
});
