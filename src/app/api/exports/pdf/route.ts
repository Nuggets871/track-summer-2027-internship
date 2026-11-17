import { NextResponse } from "next/server";
import { buildApplicationsSummaryPdf, buildWeekPlanPdf, exportFileName } from "@/lib/exports/pdf";

/**
 * PDF exports. `kind=recapitulatif` is the summary to hand to an advisor,
 * `kind=planning` is the printable week. Both are scoped to the signed-in
 * account by the data layer.
 */
export async function GET(req: Request) {
  const kind = new URL(req.url).searchParams.get("kind") === "planning" ? "planning" : "recapitulatif";

  const bytes = kind === "planning" ? await buildWeekPlanPdf() : await buildApplicationsSummaryPdf();
  const name = exportFileName(kind, "pdf");

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${kind}.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
