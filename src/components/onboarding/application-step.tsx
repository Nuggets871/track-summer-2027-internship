"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { generateCoverLetterForApplication, generateCvForApplication } from "@/lib/actions/ai-actions";
import { At, Bubble, Confetti, FrameLead, FrameTitle, InkLines, Sheet, type FolderTab } from "@/components/onboarding/folder-scene";
import { JourneyFrame } from "@/components/onboarding/journey-frame";
import { Plume } from "@/components/onboarding/plume";

type Phase = "ready" | "writing" | "done" | "failed";
type Progress = { letter: boolean; cv: boolean };

function WritingScene() {
  return (
    <>
      <Sheet left={170} top={80} rotate={5} />
      <Sheet left={70} top={110} rotate={-4} z={6}>
        <span className="onb-hand text-lg" style={{ color: "var(--ink)" }}>
          Madame, Monsieur,
        </span>
        <InkLines widths={[92, 86, 94, 60, 90, 80]} />
      </Sheet>
      <At left={236} top={136} z={7} className="onb-breathe">
        <Plume mood="write" width={120} />
      </At>
    </>
  );
}

function DoneScene() {
  return (
    <>
      <Sheet left={96} top={110} rotate={-7} />
      <Sheet left={150} top={102} rotate={5} />
      <span
        className="onb-hand onb-pop absolute z-[6] rounded-xl border-[3px] border-primary px-3 py-0.5 text-[26px] font-bold text-primary"
        style={{ left: 212, top: 256, transform: "rotate(-10deg)", animationDelay: ".3s" }}
      >
        prête
      </span>
      <At left={10} top={132} className="onb-hop">
        <Plume mood="happy" width={110} />
      </At>
      <div className="onb-plane" style={{ right: -30, top: 0, zIndex: 8 }}>
        <svg width="150" height="110" aria-hidden="true">
          <path d="M2 100C40 96 60 70 80 52" fill="none" stroke="var(--primary-soft-foreground)" strokeWidth="3" strokeDasharray="3 9" strokeLinecap="round" />
          <path d="M78 50l66-44-30 70-12-22z" fill="var(--onb-paper)" stroke="var(--primary-shade)" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M102 54l42-48" stroke="var(--primary-shade)" strokeWidth="2" />
        </svg>
      </div>
    </>
  );
}

function SleepingScene() {
  return (
    <>
      <Sheet left={66} top={120} rotate={-6} />
      <At left={226} top={104} className="onb-breathe">
        <Plume mood="sleep" />
      </At>
      <Bubble left={318} top={6}>zzz…</Bubble>
    </>
  );
}

export function ApplicationStep({
  tabs,
  label,
  applicationId,
  company,
  title,
  aiReady,
  alreadyReady,
  language,
}: {
  tabs: FolderTab[];
  label: string;
  applicationId: string;
  company: string;
  title: string;
  aiReady: boolean;
  /** Both documents exist already: the success screen comes straight away. */
  alreadyReady: boolean;
  /** The account's default document language (Paramètres > Documents). */
  language: "FR" | "EN";
}) {
  const [phase, setPhase] = useState<Phase>(alreadyReady ? "done" : "ready");
  const [progress, setProgress] = useState<Progress>({ letter: alreadyReady, cv: alreadyReady });
  const [error, setError] = useState("");
  const started = useRef(false);

  const write = async () => {
    setPhase("writing");
    setError("");
    try {
      if (!progress.letter) {
        await generateCoverLetterForApplication(applicationId, "PROFESSIONAL", language);
        setProgress((current) => ({ ...current, letter: true }));
      }
      await generateCvForApplication(applicationId, language);
      setProgress({ letter: true, cv: true });
      setPhase("done");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "La génération n'a pas abouti.");
      setPhase("failed");
    }
  };

  // With a key in place, writing starts on arrival: the button would only
  // repeat what the previous screen already asked for.
  useEffect(() => {
    if (aiReady && phase === "ready" && !started.current) {
      started.current = true;
      void write();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finished = phase === "done";
  const scene = finished ? <DoneScene /> : !aiReady && phase === "ready" ? <SleepingScene /> : <WritingScene />;

  return (
    <JourneyFrame
      // Only the letter tab becomes done: a step skipped earlier (the AI key)
      // stays open, and the home page keeps asking for it.
      tabs={finished ? tabs.map((tab, index) => (index === tabs.length - 1 ? { ...tab, state: "done" } : tab)) : tabs}
      label={finished ? "envoyé !" : label}
      scene={scene}
      overlay={finished ? <Confetti /> : undefined}
      later={finished ? "Aller à l'accueil" : undefined}
    >
      {finished ? (
        <>
          <FrameTitle>
            Ta candidature
            <br />
            est prête.
          </FrameTitle>
          <FrameLead>
            {company}, {title}.
          </FrameLead>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" asChild>
              <Link href={`/opportunities/${applicationId}`}>Voir ma candidature</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/bienvenue/offre">Une autre offre</Link>
            </Button>
          </div>
        </>
      ) : !aiReady && phase === "ready" ? (
        <>
          <FrameTitle>
            Plume dort
            <br />
            encore.
          </FrameTitle>
          <FrameLead>Sans clé IA, ta lettre et ton CV partent d&apos;un modèle simple, à retoucher toi-même.</FrameLead>
          <div className="flex flex-wrap items-center gap-5">
            <Button size="lg" asChild>
              <Link href="/bienvenue/ia">Réveiller Plume</Link>
            </Button>
            <button type="button" className="text-sm font-semibold text-primary" onClick={() => void write()}>
              Partir du modèle
            </button>
          </div>
        </>
      ) : (
        <>
          <FrameTitle>{phase === "failed" ? "Plume a buté." : "Plume écrit."}</FrameTitle>
          {phase === "failed" ? <FrameLead>{error}</FrameLead> : null}
          <ul className="flex flex-col gap-3.5 text-base font-semibold">
            {(
              [
                ["letter", "Ta lettre pour " + company],
                ["cv", "Ton CV ajusté à l'offre"],
              ] as const
            ).map(([key, text]) => (
              <li key={key} className="flex items-center gap-3">
                {progress[key] ? (
                  <span className="flex size-[30px] items-center justify-center rounded-full bg-success-soft text-success">
                    <Check className="size-[18px]" />
                  </span>
                ) : phase === "writing" ? (
                  <Loader2 className="size-[30px] animate-spin text-primary" />
                ) : (
                  <span className="size-[30px] rounded-full border-[3px] border-border" />
                )}
                {text}
              </li>
            ))}
          </ul>
          {phase === "failed" ? (
            <div className="mt-8">
              <Button size="lg" onClick={() => void write()}>
                Réessayer
              </Button>
            </div>
          ) : null}
        </>
      )}
    </JourneyFrame>
  );
}
