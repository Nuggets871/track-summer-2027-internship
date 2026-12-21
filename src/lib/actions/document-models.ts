"use server";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { readTemplateParagraphs } from "@/lib/docx-template";

/**
 * The models the documents are written from, gathered on the Documents page:
 * the Word CV whose layout is kept, and the spontaneous application email
 * whose tone and length guide each new message. The reference cover letter
 * keeps its own actions in profile.ts.
 */

const MAX_TEMPLATE_BYTES = 10 * 1024 * 1024;
/** A CV with fewer lines than this is not a CV to adapt. */
const MIN_TEMPLATE_PARAGRAPHS = 3;

function refreshModels() {
  revalidatePath("/documents");
  revalidatePath("/opportunities", "layout");
}

export async function importCvTemplate(formData: FormData): Promise<{ paragraphs: number }> {
  // The session before the file is unzipped and read.
  const { id: userId } = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new Error("Aucun fichier fourni");
  if (file.size > MAX_TEMPLATE_BYTES) throw new Error("Fichier trop volumineux (10 Mo maximum).");
  if (!/\.docx$/i.test(file.name)) throw new Error("Le modèle doit être un fichier Word (.docx), pour que sa mise en page soit gardée.");

  const bytes = Buffer.from(await file.arrayBuffer());
  const paragraphs = await readTemplateParagraphs(bytes);
  if (paragraphs.length < MIN_TEMPLATE_PARAGRAPHS) throw new Error("Ce document ne contient presque pas de texte à adapter.");

  const uploadsDirectory = path.join(process.cwd(), "uploads");
  await mkdir(uploadsDirectory, { recursive: true });
  const storedName = `${randomUUID()}.docx`;
  await writeFile(path.join(uploadsDirectory, storedName), bytes);

  const document = await prisma.document.create({
    data: {
      userId,
      name: `${file.name.replace(/\.[^.]+$/, "")} (modèle de CV)`,
      category: "CV",
      version: "v1",
      filePath: storedName,
      fileSize: file.size,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
  });
  await prisma.user.update({ where: { id: userId }, data: { cvTemplateDocumentId: document.id } });
  refreshModels();
  return { paragraphs: paragraphs.length };
}

/** Stops using the Word model. The file stays among the imported files. */
export async function clearCvTemplate() {
  const { id: userId } = await requireUser();
  await prisma.user.update({ where: { id: userId }, data: { cvTemplateDocumentId: null } });
  refreshModels();
}

/** Saves the example email; an empty text removes it. */
export async function saveSpontaneousReference(rawText: string) {
  const text = z.string().trim().max(20_000).parse(rawText);
  const { id: userId } = await requireUser();
  await prisma.user.update({ where: { id: userId }, data: { spontaneousMessageReference: text || null } });
  refreshModels();
}
