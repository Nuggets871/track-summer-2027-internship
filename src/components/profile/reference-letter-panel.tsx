"use client";

import { useRouter } from "next/navigation";
import { FileSignature, Loader2, PencilLine, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AutoTextarea } from "@/components/profile/auto-textarea";
import {
  clearReferenceCoverLetter,
  importReferenceCoverLetter,
  saveReferenceCoverLetterText,
} from "@/lib/actions/profile";
import { cn } from "@/lib/utils";

/**
 * The reference letter, behind one button in the page header.
 *
 * It used to be a card at the foot of a long page: most people never scrolled
 * that far, and the profile itself is what the page is about. Here it is a
 * tool opened on demand, with the same three states in one dialog: none yet,
 * one stored (read or replace it), and the text editor.
 */
export function ReferenceLetterPanel({ hasLetter }: { hasLetter: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editingText, setEditingText] = useState(false);
  const [draft, setDraft] = useState("");

  const close = () => {
    setOpen(false);
    setEditingText(false);
  };

  const onFileSelected = (file: File | undefined) => {
    if (!file) return;
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        await importReferenceCoverLetter(formData);
        toast.success("Lettre de référence importée");
        close();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Impossible de lire ce fichier");
      }
    });
  };

  const save = () => {
    startTransition(async () => {
      try {
        await saveReferenceCoverLetterText(draft);
        toast.success("Lettre de référence enregistrée");
        close();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
      }
    });
  };

  const remove = () => {
    startTransition(async () => {
      try {
        await clearReferenceCoverLetter();
        toast.success("Lettre de référence supprimée");
        close();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Suppression impossible");
      }
    });
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.doc,.txt,.md"
        className="hidden"
        onChange={(e) => {
          onFileSelected(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-[12.5px] font-semibold transition-colors",
          hasLetter
            ? "border-border bg-surface text-foreground hover:bg-surface-hover"
            : "border-border-strong bg-surface text-foreground hover:bg-surface-hover",
        )}
      >
        <FileSignature className="size-4 text-primary" />
        Lettre de référence
        <span
          className={cn("size-1.5 rounded-full", hasLetter ? "bg-success" : "bg-border-strong")}
          aria-label={hasLetter ? "Lettre enregistrée" : "Aucune lettre"}
        />
      </button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Lettre de motivation de référence</DialogTitle>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              Ta propre lettre sert de modèle de voix et de structure lors de la génération. Elle ne remplace jamais ton
              profil.
            </p>
          </DialogHeader>

          <DialogBody className="pb-3">
            {editingText ? (
              <div className="flex flex-col gap-2">
                <p className="text-[11.5px] text-muted-foreground">
                  Le texte extrait du fichier. Corrige-le si l&apos;extraction a laissé des artefacts.
                </p>
                <AutoTextarea
                  minRows={14}
                  maxHeight={520}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label="Texte de la lettre de référence"
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background/50 px-4 py-4">
                {hasLetter ? (
                  <FileSignature className="size-4 text-primary" />
                ) : (
                  <span className="size-2 rounded-full bg-border-strong" aria-hidden />
                )}
                <p className="min-w-0 flex-1 text-[13px] text-foreground">
                  {hasLetter
                    ? "Une lettre de référence est enregistrée."
                    : "Aucune lettre pour l'instant : la génération utilisera uniquement ton profil."}
                </p>
              </div>
            )}
          </DialogBody>

          <DialogFooter className="flex-wrap">
            {editingText ? (
              <>
                <Button variant="outline" onClick={() => setEditingText(false)} disabled={pending}>
                  Retour
                </Button>
                <Button onClick={save} disabled={pending || !draft.trim()}>
                  {pending ? "Enregistrement..." : "Enregistrer le texte"}
                </Button>
              </>
            ) : (
              <>
                {hasLetter && (
                  <Button variant="ghost" onClick={remove} disabled={pending} className="text-danger-foreground">
                    <Trash2 className="size-3.5" /> Supprimer
                  </Button>
                )}
                <div className="flex-1" />
                {hasLetter && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDraft("");
                      setEditingText(true);
                    }}
                    disabled={pending}
                  >
                    <PencilLine className="size-3.5" /> Modifier
                  </Button>
                )}
                <Button onClick={() => inputRef.current?.click()} disabled={pending}>
                  {pending ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />}
                  {hasLetter ? "Remplacer par un fichier" : "Importer un fichier"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
