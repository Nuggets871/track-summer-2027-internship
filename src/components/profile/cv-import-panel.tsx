"use client";

import { useRef, useState, useTransition, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { Loader2, type LucideIcon, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Hint } from "@/components/ui/tooltip";
import { applyCvToProfile, enrichCvWithAI, uploadAndParseCv, type CvParsePreview } from "@/lib/actions/profile";
import { mergeParsedCvData } from "@/lib/cv-parsed-data";

const ACCEPT = ".pdf,.docx,.doc,.txt";

/* --- Shared pieces --------------------------------------------------------
 * The CV is imported from two places: the profile page and the first-run
 * screen. Both go through `useCvImport`, so the file rules and the
 * "nothing is written until confirmed" rule live once. Its fields are then
 * edited in the same form as anything typed by hand.
 * ------------------------------------------------------------------------ */

/** Upload, read, fill. Nothing reaches the profile before `confirm`. */
export function useCvImport({
  onFilled,
}: {
  /** Called once the file's fields are written to the profile. The profile
   * page re-reads the form, the first-run page opens the form and carries its
   * return destination. Absent, the current page is simply revalidated. */
  onFilled?: () => void;
} = {}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [enriching, setEnriching] = useState(false);
  const [readingName, setReadingName] = useState<string | null>(null);
  const [preview, setPreview] = useState<CvParsePreview | null>(null);

  const openFilePicker = () => inputRef.current?.click();
  const close = () => setPreview(null);

  const read = (file: File | undefined) => {
    if (!file) return;
    setReadingName(file.name);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const result = await uploadAndParseCv(formData);
        setPreview(result);
        // No toast when nothing was detected: the short summary that just
        // opened says why, and two messages for one event is noise.
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Impossible de lire ce fichier");
      } finally {
        setReadingName(null);
      }
    });
  };

  const confirm = () => {
    if (!preview) return;
    const d = preview.detected;
    startTransition(async () => {
      await applyCvToProfile({
        documentId: preview.documentId,
        rawText: preview.rawText,
        firstName: d?.firstName ?? null,
        lastName: d?.lastName ?? null,
        phone: d?.phone ?? null,
        location: d?.location ?? null,
        headline: d?.headline ?? null,
        summary: d?.summary ?? null,
        educationLevel: d?.educationLevel ?? null,
        fieldOfStudy: d?.fieldOfStudy ?? null,
        graduationYear: d?.graduationYear ?? null,
        yearsOfExperience: d?.yearsOfExperience ?? null,
        skills: d?.skills ?? [],
        languages: d?.languages ?? [],
        experiences: d?.experiences ?? [],
        educationHistory: d?.educationHistory ?? [],
        projects: d?.projects ?? [],
      });
      toast.success("Profil rempli à partir du CV");
      setPreview(null);
      // Both callers reload after import; that reads the just-written
      // profile. If a screen does not supply a destination, refresh this one
      // so server-rendered sections pick up the new values.
      if (onFilled) onFilled();
      else router.refresh();
    });
  };

  const enrich = () => {
    if (!preview || !preview.aiConfigured || preview.source === "ai") return;
    const { documentId, rawText } = preview;
    setEnriching(true);
    startTransition(async () => {
      try {
        const detected = await enrichCvWithAI(rawText);
        setPreview((current) =>
          current?.documentId === documentId
            ? { ...current, detected: mergeParsedCvData(current.detected, detected), source: "ai", problem: null }
            : current,
        );
        toast.success("Lecture IA terminée. Vérifie les champs dans ton profil.");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Lecture IA impossible");
      } finally {
        setEnriching(false);
      }
    });
  };

  return {
    inputRef,
    openFilePicker,
    read,
    pending,
    readingName,
    preview,
    close,
    confirm,
    enrich,
    enriching,
  };
}

export type CvImport = ReturnType<typeof useCvImport>;

/** The hidden file input both entry points share. */
export function CvFileInput({
  inputRef,
  onFile,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  onFile: (file: File | undefined) => void;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPT}
      className="hidden"
      onChange={(e) => {
        onFile(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );
}

/**
 * A compact action that reads a CV: one button in a page header or a form
 * bar, with the read summary in a dialog. The wand says what the upload does,
 * not that the file is submitted to an employer.
 */
export function CvButton({
  cv,
  icon: Icon,
  label,
  title,
  variant = "soft",
}: {
  cv: CvImport;
  icon: LucideIcon;
  label: string;
  title: string;
  /** soft: a tinted button; plain: a quiet text button. */
  variant?: "soft" | "plain";
}) {
  return (
    <>
      <CvFileInput inputRef={cv.inputRef} onFile={cv.read} />
      <Hint label={title}>
      <button
        type="button"
        onClick={cv.openFilePicker}
        disabled={cv.pending}
        className={
          variant === "soft"
            ? "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary-soft px-3.5 py-2 text-[12.5px] font-semibold text-primary-soft-foreground transition-colors hover:bg-primary-soft/70 disabled:pointer-events-none disabled:opacity-50"
            : "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-primary-soft-foreground transition-colors hover:bg-primary-soft/50 disabled:cursor-not-allowed disabled:opacity-55"
        }
      >
        {cv.readingName ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />}
        {cv.readingName ? "Lecture..." : label}
      </button>
      </Hint>
      <CvImportDialog cv={cv} />
    </>
  );
}

/**
 * What the AI read, as a summary: what it found, how much, and one button.
 *
 * It does not ask the person to decide field by field. The fields land in the
 * profile form either way, and that is where they are edited: one screen that
 * both reviews and corrects, rather than a review sheet that disappears once
 * accepted.
 */
export function CvImportDialog({ cv }: { cv: CvImport }) {
  const detected = cv.preview?.detected;
  return (
    <Dialog open={!!cv.preview} onOpenChange={(open) => !open && cv.close()}>
      <DialogContent
        style={{ outline: "none" }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.target as HTMLElement | null)?.focus({ preventScroll: true });
        }}
      >
        <DialogHeader>
          <DialogTitle>{detected ? "Ton CV est lu" : "CV enregistré"}</DialogTitle>
          <p className="text-[13px] text-muted-foreground">
            {detected
              ? "Ses informations vont pré-remplir ton profil, que tu pourras corriger juste après."
              : "Le fichier est conservé. Tu peux compléter le formulaire à la main."}
          </p>
        </DialogHeader>

        <DialogBody className="pb-2">
          <p className="mb-2 text-[11.5px] text-muted-foreground">
            {cv.preview?.source === "ai" ? "Lecture enrichie par l'IA, à vérifier." : "Repérage par règles, sans appel à l'IA."}
          </p>
          {detected ? (
            <>
              <CvSummary detected={detected} />
              {cv.preview?.problem && (
                <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">{cv.preview.problem}</p>
              )}
            </>
          ) : (
            <p className="py-2 text-[13px] text-muted-foreground">
              {cv.preview?.problem ?? "Aucune information structurée détectée."}
            </p>
          )}
          {cv.preview?.aiConfigured && cv.preview.source === "rules" && (
            <EnrichButton onClick={cv.enrich} pending={cv.enriching} />
          )}
        </DialogBody>

        <DialogFooter>
          {detected ? (
            <>
              <button
                type="button"
                onClick={cv.close}
                disabled={cv.pending}
                className="rounded-lg px-2 py-1 text-[13px] font-medium text-muted-foreground hover:text-foreground"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={cv.confirm}
                disabled={cv.pending}
                className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-45"
              >
                {cv.pending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" /> Enregistrement...
                  </>
                ) : (
                  "Remplir mon profil"
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={cv.close}
              disabled={cv.pending}
              className="btn-press rounded-xl bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Fermer
            </button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EnrichButton({ onClick, pending }: { onClick: () => void; pending: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-55"
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
      {pending ? "Lecture IA en cours..." : "Améliorer avec l'IA"}
    </button>
  );
}

/** The read, in one line per part of the profile: what was found, and how
 * much of it. The same order as the form's own parts. */
export function CvSummary({ detected }: { detected: NonNullable<CvParsePreview["detected"]> }) {
  const fullName = [detected.firstName, detected.lastName].filter(Boolean).join(" ");
  const rows = [
    { label: "Identité", value: fullName || detected.headline },
    { label: "Expériences", value: count(detected.experiences.length, "poste") },
    { label: "Formation", value: count(detected.educationHistory.length, "formation") },
    { label: "Compétences", value: count(detected.skills.length, "compétence") },
    { label: "Langues", value: count(detected.languages.length, "langue") },
    { label: "Projets", value: count(detected.projects.length, "projet") },
  ].filter((row) => row.value);

  return (
    <ul className="flex flex-col divide-y divide-border">
      {rows.map((row) => (
        <li key={row.label} className="flex items-baseline justify-between gap-3 py-2">
          <span className="text-[12px] font-medium text-muted-foreground">{row.label}</span>
          <span className="min-w-0 flex-1 truncate text-right text-[13px] text-foreground">{row.value}</span>
        </li>
      ))}
    </ul>
  );
}

function count(n: number, one: string) {
  if (n === 0) return null;
  return `${n} ${one}${n > 1 ? (one.endsWith("s") ? "" : "s") : ""}`;
}
