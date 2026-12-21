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
  /** Written into the student's Word model (downloaded with ?model=1). */
  inModel: boolean;
  /** Laid out by the app, so also downloadable in PDF. */
  inAppLayout: boolean;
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

/** The models the documents are written from. */
export type DocumentModelsState = {
  cvTemplateName: string | null;
  referenceLetter: string | null;
  spontaneousReference: string | null;
};

export type DocumentsLibrary = {
  models: DocumentModelsState;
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

  const [user, cvs, letters, files] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { cvTemplateDocumentId: true, coverLetterReference: true, spontaneousMessageReference: true },
    }),
    prisma.generatedCv.findMany({
      where: { OR: [{ content: { not: null } }, { templateContent: { not: null } }], application: ofLiveApplication },
      orderBy: { updatedAt: "desc" },
      select: { status: true, language: true, updatedAt: true, content: true, templateContent: true, application: applicationFields },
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

  const generated = (row: (typeof letters)[number], kinds: { inModel: boolean; inAppLayout: boolean }): GeneratedDocumentRow => ({
    applicationId: row.application.id,
    company: row.application.company.name,
    title: row.application.title,
    status: row.status,
    language: row.language,
    updatedAt: row.updatedAt,
    ...kinds,
  });
  const cvTemplate = user.cvTemplateDocumentId ? files.find((file) => file.id === user.cvTemplateDocumentId) : undefined;

  return {
    models: {
      cvTemplateName: cvTemplate?.name.replace(/ \(modèle de CV\)$/, "") ?? null,
      referenceLetter: user.coverLetterReference,
      spontaneousReference: user.spontaneousMessageReference,
    },
    cvs: cvs.map((row) => generated(row, { inModel: Boolean(row.templateContent), inAppLayout: Boolean(row.content) })),
    letters: letters.map((row) => generated(row, { inModel: false, inAppLayout: true })),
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
