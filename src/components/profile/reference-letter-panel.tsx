"use client";

import { useRouter } from "next/navigation";
import { FileSignature, Loader2, PencilLine, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  clearReferenceCoverLetter,
  importReferenceCoverLetter,
  saveReferenceCoverLetterText,
} from "@/lib/actions/profile";

/**
 * The reference letter, behind one button among the models of the Documents
 * page: a tool opened on demand, with three states in one dialog: none yet,
 * one stored (read or replace it), and the text editor.
 */
export function ReferenceLetterPanel({ letter, label = "Lettre de référence", size = "default" }: { letter: string | null; label?: string; size?: "default" | "sm" }) {
  const hasLetter = Boolean(letter);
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
        className={buttonVariants({ variant: "soft", shape: "pill", size })}
      >
        <FileSignature />
        {label}
      </button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogContent size={editingText ? "xl" : "lg"} className={editingText ? "flex h-[92dvh] max-h-[92dvh] flex-col" : undefined}>
          <DialogHeader>
            <DialogTitle>Lettre de motivation de référence</DialogTitle>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              Ta propre lettre sert de modèle de voix et de structure lors de la génération. Elle ne remplace jamais ton
              profil.
            </p>
          </DialogHeader>

          <DialogBody className={editingText ? "min-h-0 flex-1 pb-3" : "pb-3"}>
            {editingText ? (
              <div className="flex h-full flex-col gap-2">
                <p className="text-[11.5px] text-muted-foreground">
                  Le texte extrait du fichier. Corrige-le si l&apos;extraction a laissé des artefacts.
                </p>
                <Textarea
                  className="min-h-0 flex-1 resize-none overflow-y-auto leading-relaxed"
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
                      setDraft(letter ?? "");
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
