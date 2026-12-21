"use client";

import { useRouter } from "next/navigation";
import { FileText, Loader2, Mail, PenLine, Send, UploadCloud } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ReferenceLetterPanel } from "@/components/profile/reference-letter-panel";
import { clearCvTemplate, importCvTemplate, saveSpontaneousReference } from "@/lib/actions/document-models";

/** One model: what it is, where it stands, and its buttons. */
function ModelRow({ icon: Icon, title, state, children }: { icon: typeof Mail; title: string; state: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="block text-[13px] text-muted-foreground">{state}</span>
      </span>
      <span className="flex shrink-0 flex-wrap items-center gap-1.5">{children}</span>
    </li>
  );
}

function CvTemplateButtons({ hasTemplate }: { hasTemplate: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  const onFile = (file: File | undefined) => {
    if (!file) return;
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const { paragraphs } = await importCvTemplate(formData);
        toast.success(`Modèle enregistré : ${paragraphs} lignes de texte à adapter`);
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Impossible de lire ce fichier");
      }
    });
  };

  const remove = () =>
    startTransition(async () => {
      await clearCvTemplate();
      toast.success("Modèle retiré");
      router.refresh();
    });

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {hasTemplate && (
        <Button size="sm" variant="ghost" shape="pill" onClick={remove} disabled={pending}>
          Retirer
        </Button>
      )}
      <Button size="sm" variant="soft" shape="pill" onClick={() => inputRef.current?.click()} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <UploadCloud />}
        {hasTemplate ? "Remplacer" : "Importer un .docx"}
      </Button>
    </>
  );
}

function SpontaneousReferenceButton({ reference }: { reference: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(reference ?? "");
  const [pending, startTransition] = useTransition();

  const save = (text: string) =>
    startTransition(async () => {
      try {
        await saveSpontaneousReference(text);
        toast.success(text.trim() ? "Mail modèle enregistré" : "Mail modèle retiré");
        setOpen(false);
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Enregistrement impossible");
      }
    });

  return (
    <>
      <Button
        size="sm"
        variant="soft"
        shape="pill"
        onClick={() => {
          setDraft(reference ?? "");
          setOpen(true);
        }}
      >
        <PenLine /> {reference ? "Modifier" : "Coller un mail"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="xl" className="flex h-[92dvh] max-h-[92dvh] flex-col">
          <DialogHeader>
            <DialogTitle>Mail de candidature spontanée</DialogTitle>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              Colle un mail que tu as envoyé. Les prochains messages en reprennent le ton, la longueur et la structure, avec le contenu de chaque entreprise.
            </p>
          </DialogHeader>
          {/* The field takes the room left and scrolls on its own, so the title
              and the buttons stay in sight however long the email is. */}
          <DialogBody className="min-h-0 flex-1 pb-3">
            <Textarea
              className="h-full resize-none overflow-y-auto leading-relaxed"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={"Bonjour Madame Durand,\n\n..."}
              aria-label="Texte du mail modèle"
            />
          </DialogBody>
          <DialogFooter className="flex-wrap">
            {reference && (
              <Button variant="ghost" onClick={() => save("")} disabled={pending} className="text-danger-foreground">
                Retirer
              </Button>
            )}
            <div className="flex-1" />
            <Button onClick={() => save(draft)} disabled={pending || !draft.trim()}>
              {pending ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * The three models the documents are written from. Each one is the
 * student's own: a Word CV whose layout is kept, a letter whose voice is
 * kept, an email whose manner is kept. The content always comes from the
 * offer and the profile.
 */
export function DocumentModels({
  cvTemplateName,
  referenceLetter,
  spontaneousReference,
}: {
  cvTemplateName: string | null;
  referenceLetter: string | null;
  spontaneousReference: string | null;
}) {
  return (
    <ul className="divide-y divide-border">
      <ModelRow icon={FileText} title="CV Word" state={cvTemplateName ?? "Sa mise en page est gardée, seul le texte s'adapte à chaque offre."}>
        <CvTemplateButtons hasTemplate={Boolean(cvTemplateName)} />
      </ModelRow>
      <ModelRow icon={Mail} title="Lettre de motivation" state={referenceLetter ? "Enregistrée" : "Chaque nouvelle lettre reprend sa voix et sa structure."}>
        <ReferenceLetterPanel letter={referenceLetter} label={referenceLetter ? "Voir" : "Ajouter"} size="sm" />
      </ModelRow>
      <ModelRow
        icon={Send}
        title="Mail de candidature spontanée"
        state={spontaneousReference ? spontaneousReference.replace(/\s+/g, " ").slice(0, 90) + (spontaneousReference.length > 90 ? "..." : "") : "Chaque message reprend son ton et sa longueur."}
      >
        <SpontaneousReferenceButton reference={spontaneousReference} />
      </ModelRow>
    </ul>
  );
}
