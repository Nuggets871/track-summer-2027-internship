"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { logActivity } from "@/lib/data/activity";
import { MAX_DOCUMENT_BYTES, readDocumentCategory, storeApplicationDocument } from "@/lib/document-storage";

export async function uploadApplicationDocument(applicationId: string, formData: FormData) {
  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) throw new Error("Aucun fichier fourni");
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error("Fichier trop volumineux (15 Mo maximum).");
  const document = await storeApplicationDocument({
    applicationId,
    fileName: file.name,
    category: readDocumentCategory(String(formData.get("category") ?? "OTHER")),
    bytes: Buffer.from(await file.arrayBuffer()),
    mimeType: file.type || null,
  });
  revalidatePath(`/opportunities/${applicationId}`);
  return document.id;
}

export async function deleteApplicationDocument(id: string) {
  const { id: userId } = await requireUser();
  const document = await prisma.document.findFirst({ where: { id, userId } });
  if (!document) return;
  await prisma.document.delete({ where: { id } });
  if (document.applicationId) {
    await logActivity(document.applicationId, "DOCUMENT", `Document supprimé : ${document.name}`);
    revalidatePath(`/opportunities/${document.applicationId}`);
  }
}
