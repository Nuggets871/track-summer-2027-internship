import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";

/** A CV or a letter written for one application. */
export type GeneratedDocumentRow = {
  applicationId: string;
  company: string;
  title: string;
  status: string;
  language: string | null;
  updatedAt: Date;
};

/** A file the student brought in: an imported CV, a reference letter, an
 * attachment of an application. */
export type UploadedDocumentRow = {
  id: string;
  name: string;
  category: string;
  fileSize: number | null;
  createdAt: Date;
  application: { id: string; label: string } | null;
};

export type DocumentsLibrary = {
  cvs: GeneratedDocumentRow[];
  letters: GeneratedDocumentRow[];
  files: UploadedDocumentRow[];
};

/** Every document of the account, newest first. Applications in the trash
 * keep theirs out of sight, as everywhere else. */
export async function getDocumentsLibrary(): Promise<DocumentsLibrary> {
  const { id: userId } = await requireUser();
  const ofLiveApplication = { userId, deletedAt: null };
  const applicationFields = { select: { id: true, title: true, company: { select: { name: true } } } } as const;

  const [cvs, letters, files] = await Promise.all([
    prisma.generatedCv.findMany({
      where: { content: { not: null }, application: ofLiveApplication },
      orderBy: { updatedAt: "desc" },
      select: { status: true, language: true, updatedAt: true, application: applicationFields },
    }),
    prisma.coverLetter.findMany({
      where: { content: { not: null }, application: ofLiveApplication },
      orderBy: { updatedAt: "desc" },
      select: { status: true, language: true, updatedAt: true, application: applicationFields },
    }),
    prisma.document.findMany({
      where: { userId, OR: [{ applicationId: null }, { application: { deletedAt: null } }] },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, category: true, fileSize: true, createdAt: true, application: applicationFields },
    }),
  ]);

  const generated = (row: (typeof cvs)[number]): GeneratedDocumentRow => ({
    applicationId: row.application.id,
    company: row.application.company.name,
    title: row.application.title,
    status: row.status,
    language: row.language,
    updatedAt: row.updatedAt,
  });

  return {
    cvs: cvs.map(generated),
    letters: letters.map(generated),
    files: files.map((file) => ({
      id: file.id,
      name: file.name,
      category: file.category,
      fileSize: file.fileSize,
      createdAt: file.createdAt,
      application: file.application ? { id: file.application.id, label: `${file.application.company.name} · ${file.application.title}` } : null,
    })),
  };
}
