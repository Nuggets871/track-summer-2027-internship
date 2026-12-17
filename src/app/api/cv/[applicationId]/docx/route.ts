import { NextResponse } from "next/server";
import { buildCvDocx, buildTemplateCvDocx, cvFileName, loadCvExportContext } from "@/lib/cv-export";

const WORD_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function wordFile(buffer: Buffer, name: string) {
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": WORD_TYPE,
      "Content-Disposition": `attachment; filename="cv.docx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}

/** The CV in Word: in the app's layout, or with ?model=1 in the candidate's own model. */
export async function GET(request: Request, { params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;

  if (new URL(request.url).searchParams.get("model") === "1") {
    const filled = await buildTemplateCvDocx(applicationId);
    if (!filled) return NextResponse.json({ error: "Aucun CV écrit dans ton modèle pour cette candidature" }, { status: 404 });
    return wordFile(filled.buffer, filled.fileName);
  }

  const context = await loadCvExportContext(applicationId);
  if (!context) return NextResponse.json({ error: "Aucun CV enregistré pour cette candidature" }, { status: 404 });
  return wordFile(await buildCvDocx(context), cvFileName(context, "docx"));
}
