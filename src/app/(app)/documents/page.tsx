import Link from "next/link";
import { Download, FileText, Mail, Paperclip, Stamp } from "lucide-react";
import { getDocumentsLibrary, type GeneratedDocumentRow } from "@/lib/data/documents";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionList } from "@/components/ui/page";
import { PageHeader } from "@/components/ui/page-header";
import { Hint } from "@/components/ui/tooltip";
import { DOCUMENT_CATEGORIES, labelFor } from "@/lib/constants";
import { DocumentModels } from "@/components/documents/document-models";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Documents" };

type Kind = "cv" | "letter";

/** A CV is "prêt", a letter "prête": the statuses agree with the document. */
const STATUS: Record<Kind, Record<string, string>> = {
  cv: { DRAFT: "Brouillon", TO_REVIEW: "À relire", READY: "Prêt", SENT: "Envoyé" },
  letter: { DRAFT: "Brouillon", TO_REVIEW: "À relire", READY: "Prête", SENT: "Envoyée" },
};
const STATUS_VARIANT: Record<string, "default" | "warning" | "success" | "primary"> = {
  DRAFT: "default",
  TO_REVIEW: "warning",
  READY: "success",
  SENT: "primary",
};

const ICON_LINK =
  "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-muted-foreground transition-colors hover:bg-primary-soft hover:text-primary-soft-foreground";

function fileSize(bytes: number | null): string | null {
  if (!bytes) return null;
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

function GeneratedRow({ row, kind }: { row: GeneratedDocumentRow; kind: Kind }) {
  const studio = `/opportunities/${row.applicationId}/${kind === "cv" ? "cv" : "letter"}`;
  const api = `/api/${kind === "cv" ? "cv" : "cover-letter"}/${row.applicationId}`;
  return (
    <li className="group flex min-h-11 items-center gap-3 rounded-[14px] px-3 py-2.5 transition-colors hover:bg-surface-hover/60">
      <Link href={studio} className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">
          {row.company} <span className="hidden font-normal text-muted-foreground sm:inline">· {row.title}</span>
        </span>
        {/* On a phone the download buttons take the end of the line: the post gets its own. */}
        <span className="block truncate text-[13px] text-muted-foreground sm:hidden">{row.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          <Badge variant={STATUS_VARIANT[row.status] ?? "default"}>{STATUS[kind][row.status] ?? row.status}</Badge>
          {row.language && <span>{row.language === "EN" ? "Anglais" : "Français"}</span>}
          <span>modifié le {formatDate(row.updatedAt)}</span>
        </span>
      </Link>
      <span className="flex shrink-0 items-center">
        {row.inAppLayout && (
          <Hint label="Télécharger en PDF">
            <a href={`${api}/pdf`} className={ICON_LINK} download>
              <Download className="size-3.5" /> PDF
            </a>
          </Hint>
        )}
        {row.inAppLayout && (
          <Hint label="Télécharger en Word">
            <a href={`${api}/docx`} className={ICON_LINK} download>
              <Download className="size-3.5" /> Word
            </a>
          </Hint>
        )}
        {row.inModel && (
          <Hint label="Télécharger dans ton modèle Word">
            <a href={`${api}/docx?model=1`} className={ICON_LINK} download>
              <Download className="size-3.5" /> Mon modèle
            </a>
          </Hint>
        )}
      </span>
    </li>
  );
}

/**
 * Every document of the search in one place: the CVs and letters written for
 * each application, and the files brought in. A past letter is found here
 * without reopening the application it was written for.
 */
export default async function DocumentsPage() {
  const { models, cvs, letters, files } = await getDocumentsLibrary();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Documents" count={cvs.length + letters.length + files.length || undefined} />

      <SectionList id="mes-modeles" title="Mes modèles" icon={Stamp}>
        <DocumentModels {...models} />
      </SectionList>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <SectionList title="CV adaptés" icon={FileText} count={cvs.length}>
          {cvs.length === 0 ? (
            <EmptyState size="sm" title="Aucun CV adapté" description="Ouvre une candidature et génère son CV." />
          ) : (
            <ul className="divide-y divide-border">
              {cvs.map((row) => (
                <GeneratedRow key={row.applicationId} row={row} kind="cv" />
              ))}
            </ul>
          )}
        </SectionList>

        <SectionList title="Lettres de motivation" icon={Mail} count={letters.length}>
          {letters.length === 0 ? (
            <EmptyState size="sm" title="Aucune lettre" description="Ouvre une candidature et génère sa lettre." />
          ) : (
            <ul className="divide-y divide-border">
              {letters.map((row) => (
                <GeneratedRow key={row.applicationId} row={row} kind="letter" />
              ))}
            </ul>
          )}
        </SectionList>
      </div>

      {files.length > 0 && (
        <SectionList title="Fichiers importés" icon={Paperclip} count={files.length}>
          <ul className="divide-y divide-border">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{file.name}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                    <Badge>{labelFor(DOCUMENT_CATEGORIES, file.category)}</Badge>
                    {file.application ? (
                      <Link href={`/opportunities/${file.application.id}`} className="truncate hover:text-foreground hover:underline">
                        {file.application.label}
                      </Link>
                    ) : null}
                    <span>ajouté le {formatDate(file.createdAt)}</span>
                    {fileSize(file.fileSize) && <span>{fileSize(file.fileSize)}</span>}
                  </span>
                </span>
                <Hint label="Télécharger le fichier">
                  <a href={`/api/documents/${file.id}`} className={ICON_LINK} download aria-label={`Télécharger ${file.name}`}>
                    <Download className="size-3.5" />
                  </a>
                </Hint>
              </li>
            ))}
          </ul>
        </SectionList>
      )}
    </div>
  );
}
