import { NextResponse } from "next/server";
import { buildApplicationsWorkbook } from "@/lib/exports/excel";
import { exportFileName } from "@/lib/exports/pdf";

/** The Excel workbook: the application log and a month-by-month summary. */
export async function GET() {
  const buffer = await buildApplicationsWorkbook();
  const name = exportFileName("recapitulatif", "xlsx");

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="candidatures.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
