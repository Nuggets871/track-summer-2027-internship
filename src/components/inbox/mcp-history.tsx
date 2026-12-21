"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, History, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { undoMcpChanges, type UndoResult } from "@/lib/actions/mcp-history";
import type { EncodedRow, HistoryChange, HistorySession } from "@/lib/mcp/change-log";
import { cn, formatDate, formatDateTime } from "@/lib/utils";

/** What each tool did, in a few words. */
const TOOL_LABELS: Record<string, string> = {
  addInternships: "Piste ajoutée",
  addSpontaneousTargets: "Cible spontanée ajoutée",
  setApplicationStatus: "Statut changé",
  markSent: "Marquée envoyée",
  appendNote: "Note ajoutée",
  generateCoverLetter: "Lettre générée",
  generateCv: "CV généré",
  convertLead: "Piste convertie",
  discardLead: "Piste écartée",
  updateCandidateProfile: "Profil modifié",
  setReferenceCoverLetter: "Lettre de référence remplacée",
  setSpontaneousMessageReference: "Mail modèle remplacé",
  updateSearchPreferences: "Préférences modifiées",
  updateApplication: "Candidature modifiée",
  deleteApplication: "Mise à la corbeille",
  restoreApplication: "Restaurée",
  saveCoverLetter: "Lettre écrite",
  saveCv: "CV écrit",
  adaptCvToTemplate: "CV adapté au modèle Word",
  generateSpontaneousMessage: "Message spontané rédigé",
  saveCompatibility: "Compatibilité estimée",
  recalculateCompatibility: "Compatibilité recalculée",
  uploadDocument: "Document ajouté",
  deleteDocument: "Document supprimé",
};

/** Column names a person reads. Anything missing shows as is. */
const FIELD_LABELS: Record<string, string> = {
  title: "Intitulé", companyId: "Entreprise", countryId: "Pays", cityId: "Ville", jobUrl: "Lien", source: "Source",
  deadline: "Date limite", appliedAt: "Envoyée le", potentialStartDate: "Début", durationMonths: "Durée (mois)",
  salaryAmount: "Rémunération", salaryCurrency: "Devise", statusId: "Statut", nextAction: "Prochaine action",
  nextActionDate: "Date de la prochaine action", followUpCount: "Relances", followUpAt: "Relance prévue",
  lastInteractionAt: "Dernier échange", notes: "Notes", deletedAt: "Corbeille", messageDraft: "Message",
  content: "Contenu", templateContent: "Contenu (modèle Word)", templateDocumentId: "Modèle Word", status: "Statut", version: "Version", language: "Langue", tone: "Ton",
  matchScore: "Score", recommendation: "Recommandation", eligibilityStatus: "Éligibilité", strengths: "Points forts",
  watchouts: "Points de vigilance", missingSkills: "Compétences manquantes", matchBreakdown: "Détail du score",
  headline: "Titre", summary: "Résumé", skills: "Compétences", languages: "Langues", experiences: "Expériences",
  educationHistory: "Formation", projects: "Projets", phone: "Téléphone", location: "Localisation",
  coverLetterReference: "Lettre de référence", spontaneousMessageReference: "Mail modèle",
  preferredCountries: "Pays visés", preferredSectors: "Secteurs visés", followUpRuleDays: "Relance après (jours)",
  staleOpportunityDays: "Sans réponse après (jours)", deadlineWarningDays: "Alerte date limite (jours)",
  name: "Nom", category: "Catégorie", company: "Entreprise", role: "Poste", url: "Lien", note: "Note",
};

const MAX_SHOWN = 140;

function isEmpty(value: EncodedRow[string] | undefined): boolean {
  return value === null || value === undefined || value === "";
}

function shownValue(value: EncodedRow[string] | undefined): string {
  if (value === null || value === undefined || value === "") return "vide";
  if (typeof value === "object" && !Array.isArray(value) && "$date" in value && typeof value.$date === "string") return formatDate(value.$date);
  if (typeof value === "boolean") return value ? "oui" : "non";
  let text = String(value);
  if (typeof value === "string" && value.startsWith("[")) {
    try {
      const list = JSON.parse(value) as unknown[];
      if (list.every((item) => typeof item === "string")) text = list.join(", ") || "vide";
      else text = `${list.length} élément${list.length > 1 ? "s" : ""}`;
    } catch {
      // Not JSON after all: shown as text.
    }
  }
  return text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN)}…` : text;
}

function since(date: Date): string {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  return formatDateTime(date);
}

function ChangeLine({ change, onUndo, pending }: { change: HistoryChange; onUndo: () => void; pending: boolean }) {
  const reverted = change.revertedAt !== null;
  const created = change.before === null;
  const deleted = change.after === null;
  // A created or deleted row has every column: only a few say what it is.
  const fields = created || deleted ? [] : change.fields;
  return (
    <li className={cn("flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-4", reverted && "opacity-55")}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
          <span className={cn("font-semibold text-foreground", reverted && "line-through")}>{change.label}</span>
          <span className="text-muted-foreground">{TOOL_LABELS[change.tool] ?? change.tool}</span>
        </p>
        {fields.length > 0 && (
          <dl className="mt-1.5 grid gap-1 text-[13px]">
            {fields.map((field) => (
              <div key={field} className="grid grid-cols-[minmax(0,6.5rem)_1fr] sm:grid-cols-[minmax(0,12rem)_1fr] gap-2">
                <dt className="text-subtle-foreground">{FIELD_LABELS[field] ?? field}</dt>
                <dd className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 break-words">
                  <span className={cn("text-muted-foreground", !isEmpty(change.before?.[field]) && "line-through decoration-danger/50")}>{shownValue(change.before?.[field])}</span>
                  <ArrowRight className="size-3 shrink-0 self-center text-subtle-foreground" aria-label="devient" />
                  <span className="text-foreground">{shownValue(change.after?.[field])}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
        <span className="text-[12px] tabular-nums text-subtle-foreground">{since(change.createdAt)}</span>
        {reverted ? (
          <Badge variant="outline">Annulée</Badge>
        ) : (
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={onUndo}>
            <Undo2 /> Annuler
          </Button>
        )}
      </div>
    </li>
  );
}

function SessionCard({ session, initiallyOpen, onUndo, pending }: { session: HistorySession; initiallyOpen: boolean; onUndo: (ids: string[]) => void; pending: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const active = session.changes.filter((change) => change.revertedAt === null);
  const count = session.changes.length;
  return (
    <section className="rounded-[18px] border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-3 p-4">
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open}>
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <History className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-foreground">
              {session.connectionName} · {count} modification{count > 1 ? "s" : ""}
            </span>
            <span className="block text-[13px] text-muted-foreground">
              {formatDateTime(session.startedAt)}
              {active.length < count && ` · ${count - active.length} annulée${count - active.length > 1 ? "s" : ""}`}
            </span>
          </span>
          <ChevronDown className={cn("ml-auto size-4 shrink-0 text-subtle-foreground transition-transform", open && "rotate-180")} />
        </button>
        {active.length > 1 && (
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => onUndo(active.map((change) => change.id))}>
            <Undo2 /> Tout annuler
          </Button>
        )}
      </header>
      {open && (
        <ul className="divide-y divide-border border-t border-border px-4">
          {session.changes.map((change) => (
            <ChangeLine key={change.id} change={change} pending={pending} onUndo={() => onUndo([change.id])} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * What the assistants changed, session by session, each change undoable. An
 * undo that would erase a later edit asks first.
 */
export function McpHistory({ sessions }: { sessions: HistorySession[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { confirm, confirmDialog } = useConfirm();

  const report = (result: UndoResult) => {
    if (result.undone) toast.success(result.undone > 1 ? `${result.undone} modifications annulées` : "Modification annulée");
    for (const error of result.errors) toast.error(error);
  };

  const undo = (ids: string[]) =>
    startTransition(async () => {
      try {
        const first = await undoMcpChanges(ids);
        report(first);
        if (first.conflicts.length) {
          const accepted = await confirm({
            title: "Modifié depuis",
            message: `${first.conflicts.join(" ")} Annuler quand même remplacera ces valeurs par celles d'avant l'assistant.`,
            confirmLabel: "Annuler quand même",
          });
          if (accepted) report(await undoMcpChanges(ids, true));
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Annulation impossible.");
      }
      router.refresh();
    });

  if (!sessions.length) {
    return (
      <p className="rounded-[18px] border border-dashed border-border p-6 text-center text-[14px] text-muted-foreground">
        Rien encore : chaque modification d&apos;un assistant apparaîtra ici, annulable pendant 90 jours.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {sessions.map((session, index) => (
        <SessionCard key={session.id} session={session} initiallyOpen={index === 0} onUndo={undo} pending={pending} />
      ))}
      {confirmDialog}
    </div>
  );
}
