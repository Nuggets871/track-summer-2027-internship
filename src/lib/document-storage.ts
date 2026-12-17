import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { logActivity } from "@/lib/data/activity";

/**
 * Stores a file attached to one application, for the upload button of the
 * opportunity page and for an assistant with full access. Both go through
 * the same checks: size, extension, and an application of the account.
 */

export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
export const ALLOWED_DOCUMENT_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"]);
export const DOCUMENT_CATEGORIES = ["CV", "COVER_LETTER", "TRANSCRIPT", "PORTFOLIO", "RECOMMENDATION", "VISA", "OTHER"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export function readDocumentCategory(value: string | null | undefined): DocumentCategory {
  return (DOCUMENT_CATEGORIES as readonly string[]).includes(value ?? "") ? (value as DocumentCategory) : "OTHER";
}

export type StoredDocumentInput = {
  applicationId: string;
  /** The file name as given, extension included. */
  fileName: string;
  category: DocumentCategory;
  bytes: Buffer;
  mimeType: string | null;
};

export async function storeApplicationDocument(input: StoredDocumentInput): Promise<{ id: string; name: string }> {
  if (input.bytes.length === 0) throw new Error("Aucun fichier fourni");
  if (input.bytes.length > MAX_DOCUMENT_BYTES) throw new Error("Fichier trop volumineux (15 Mo maximum).");
  const extension = (input.fileName.match(/\.[^.]+$/)?.[0] ?? "").toLowerCase();
  if (extension && !ALLOWED_DOCUMENT_EXTENSIONS.has(extension)) throw new Error("Format non pris en charge.");

  const { id: userId } = await requireUser();
  const application = await prisma.application.findFirst({ where: { id: input.applicationId, userId }, select: { id: true } });
  if (!application) throw new Error("Candidature introuvable dans ce profil.");

  const uploadsDirectory = path.join(process.cwd(), "uploads");
  await mkdir(uploadsDirectory, { recursive: true });
  const storedName = `${randomUUID()}${extension || ".bin"}`;
  await writeFile(path.join(uploadsDirectory, storedName), input.bytes);

  const document = await prisma.document.create({
    data: {
      userId,
      name: input.fileName.replace(/\.[^.]+$/, "") || "Document",
      category: input.category,
      filePath: storedName,
      fileSize: input.bytes.length,
      mimeType: input.mimeType,
      applicationId: input.applicationId,
    },
    select: { id: true, name: true },
  });

  await logActivity(input.applicationId, "DOCUMENT", `Document ajouté : ${document.name}`);
  return document;
}

const UPLOADS_DIRECTORY = path.resolve(process.cwd(), "uploads");

/**
 * The bytes of a stored file of the account, or null when it is not there.
 * The stored path is confined to /uploads: a backup import could otherwise
 * carry a "../../etc/passwd" value and turn a read into any local file.
 */
export async function readStoredDocument(userId: string, documentId: string): Promise<Buffer | null> {
  const document = await prisma.document.findFirst({ where: { id: documentId, userId }, select: { filePath: true } });
  if (!document) return null;
  const resolved = path.resolve(UPLOADS_DIRECTORY, document.filePath);
  if (!resolved.startsWith(UPLOADS_DIRECTORY + path.sep)) return null;
  try {
    return await readFile(resolved);
  } catch {
    return null;
  }
}
