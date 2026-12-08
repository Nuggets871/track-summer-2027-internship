"use client";

import { useRouter } from "next/navigation";
import { Check, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJobImportFlow } from "@/components/job-import/use-job-import-flow";
import { At, FrameLead, FrameTitle, Sheet, type FolderTab } from "@/components/onboarding/folder-scene";
import { JourneyFrame } from "@/components/onboarding/journey-frame";

/** The offer pinned to the folder: a ticket with the company and the role. */
function Ticket({ company, title, scanning = false }: { company: string; title: string; scanning?: boolean }) {
  return (
    <div
      className="onb-pop absolute z-[6] w-[196px] overflow-hidden rounded-[14px] bg-[var(--onb-paper)] p-3.5 shadow-[0_14px_30px_-12px_var(--onb-shadow)]"
      style={{ left: 30, top: 130, transform: "rotate(-5deg)" }}
    >
      <div className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-[oklch(0.32_0.06_250)] text-[13px] font-extrabold text-white">
          {company ? company.charAt(0).toUpperCase() : "?"}
        </span>
        <span className="truncate text-xs font-bold">{company || "…"}</span>
      </div>
      <p className="mb-2 mt-2.5 line-clamp-2 text-[15px] font-extrabold tracking-[-0.01em]">{title || "Ton offre"}</p>
      <span className="onb-line" style={{ width: "90%" }} />
      <span className="onb-line mt-1.5" style={{ width: "70%" }} />
      {scanning ? <span className="onb-scan" /> : null}
    </div>
  );
}

function verdict(company: string, score: number): string {
  const name = company || "Cette offre";
  if (score >= 70) return `${name} te va bien.`;
  if (score >= 45) return `${name}, ça peut coller.`;
  return `${name}, c'est un pari.`;
}

export function OfferStep({ tabs, label }: { tabs: FolderTab[]; label: string }) {
  const router = useRouter();
  const flow = useJobImportFlow((applicationId) => router.push(`/bienvenue/candidature?offre=${applicationId}`), "link", undefined, false);
  const { step, payload, fields } = flow;
  const score = payload?.match.total ?? 0;
  // Asked for when the reading missed them; the inputs stay while typing.
  const askIdentity = Boolean(payload && !(payload.extracted.title?.trim() && payload.extracted.companyName?.trim()));
  const missingIdentity = !fields?.title.trim() || !fields?.companyName.trim();

  const scene =
    step === "review" && payload && fields ? (
      <>
        <Sheet left={160} top={124} rotate={4} />
        <Ticket company={fields.companyName} title={fields.title} />
        <At left={270} top={-70} z={7}>
          <div className="onb-ring" style={{ "--p": score, "--n": score } as React.CSSProperties}>
            <b />
          </div>
        </At>
      </>
    ) : step === "analyzing" ? (
      <>
        <Sheet left={160} top={124} rotate={4} />
        <Ticket company="" title="" scanning />
      </>
    ) : (
      <>
        <Sheet left={160} top={124} rotate={4} />
        <svg className="absolute z-[6]" style={{ left: 30, top: 126 }} width="200" height="140" aria-hidden="true">
          <rect x="2" y="2" width="196" height="136" rx="14" fill="color-mix(in oklch, var(--surface) 55%, transparent)" stroke="var(--primary)" strokeWidth="3" strokeDasharray="10 10" className="onb-ants" />
        </svg>
        <span className="onb-hand absolute z-[6] text-[30px] text-primary-soft-foreground" style={{ left: 24, top: -24, transform: "rotate(-4deg)" }}>
          une offre qui te plaît ?
        </span>
      </>
    );

  return (
    <JourneyFrame tabs={tabs} label={label} scene={scene}>
      {(step === "idle" || step === "analyzing") && (
        <>
          <FrameTitle>
            Ta première
            <br />
            offre.
          </FrameTitle>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              flow.submitUrl();
            }}
          >
            <input
              aria-label="Lien de l'offre"
              type="url"
              value={flow.url}
              onChange={(event) => flow.setUrl(event.target.value)}
              placeholder="https://… le lien de l'annonce"
              className="h-[50px] w-full rounded-[14px] border-2 border-border bg-surface px-3.5 text-[15px] outline-none focus:border-primary"
            />
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <Button size="lg" type="submit" disabled={flow.pending || !flow.url.trim()}>
                {flow.pending ? <Loader2 className="animate-spin" /> : null}
                Lire l&apos;offre
              </Button>
              <button type="button" className="text-sm font-semibold text-primary" onClick={() => flow.setStep("paste_fallback")}>
                Coller le texte à la place
              </button>
            </div>
          </form>
        </>
      )}

      {step === "paste_fallback" && (
        <>
          <FrameTitle>Colle l&apos;annonce.</FrameTitle>
          {flow.url.trim() ? <FrameLead>Ce lien ne se laisse pas lire : copie le texte de l&apos;annonce.</FrameLead> : null}
          <textarea
            aria-label="Texte de l'annonce"
            value={flow.pastedText}
            onChange={(event) => flow.setPastedText(event.target.value)}
            rows={9}
            placeholder="Le poste, les missions, le profil recherché…"
            className="w-full rounded-[14px] border-2 border-border bg-surface p-3.5 text-[15px] outline-none focus:border-primary"
          />
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <Button size="lg" onClick={flow.submitPastedText} disabled={flow.pending || !flow.pastedText.trim()}>
              {flow.pending ? <Loader2 className="animate-spin" /> : null}
              Lire l&apos;offre
            </Button>
            <button type="button" className="text-sm font-semibold text-primary" onClick={flow.reset}>
              J&apos;ai un lien
            </button>
          </div>
        </>
      )}

      {step === "review" && payload && fields && (
        <>
          <FrameTitle>{verdict(fields.companyName, score)}</FrameTitle>
          {askIdentity && (
            <FrameLead>Je n&apos;ai pas trouvé le poste ou l&apos;entreprise : complète-les pour continuer.</FrameLead>
          )}
          {askIdentity && (
            <div className="mb-6 grid gap-3 sm:grid-cols-2">
              <input
                aria-label="Poste"
                value={fields.title}
                onChange={(event) => flow.updateField("title", event.target.value)}
                placeholder="Le poste"
                className="h-11 rounded-xl border-2 border-border bg-surface px-3 text-sm outline-none focus:border-primary"
              />
              <input
                aria-label="Entreprise"
                value={fields.companyName}
                onChange={(event) => flow.updateField("companyName", event.target.value)}
                placeholder="L'entreprise"
                className="h-11 rounded-xl border-2 border-border bg-surface px-3 text-sm outline-none focus:border-primary"
              />
            </div>
          )}
          <div className="onb-stagger flex flex-col gap-3 text-base">
            {payload.match.strengths.slice(0, 2).map((strength) => (
              <p key={strength} className="flex gap-2.5">
                <Check className="mt-0.5 size-5 shrink-0 text-success" />
                {strength}
              </p>
            ))}
            {payload.match.missingSkills.slice(0, 2).map((skill) => (
              <p key={skill} className="flex items-center gap-2.5 rounded-[14px] bg-accent-soft px-3 py-2.5 text-accent-foreground">
                <span className="flex-1">
                  On te demande <b>{skill}</b>
                </span>
                <button type="button" onClick={() => flow.confirmSkill(skill)} disabled={flow.pending} className="inline-flex items-center gap-1 text-sm font-semibold">
                  <Plus className="size-3.5" /> Je l&apos;ai
                </button>
              </p>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Button size="lg" onClick={() => flow.save("PREPARE")} disabled={flow.pending || missingIdentity}>
              {flow.pending ? <Loader2 className="animate-spin" /> : null}
              Écrire ma candidature
            </Button>
            <button type="button" className="text-sm font-semibold text-primary" onClick={flow.reset}>
              Une autre offre
            </button>
          </div>
        </>
      )}
    </JourneyFrame>
  );
}
