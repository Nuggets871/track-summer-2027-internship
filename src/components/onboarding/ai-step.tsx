"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveAiConfig } from "@/lib/actions/ai-settings";
import { checkAiKey } from "@/lib/ai/check-key.client";
import { AI_PROVIDERS, type AiProviderId } from "@/lib/ai/catalog";
import { At, Bubble, FrameLead, FrameTitle, Sheet, type FolderTab } from "@/components/onboarding/folder-scene";
import { JourneyFrame } from "@/components/onboarding/journey-frame";
import { Plume } from "@/components/onboarding/plume";

/** The vendors a student can set up from here, cheapest first. The custom
 * endpoint needs a URL and a model name: that one stays in the settings. */
const CHOICES: AiProviderId[] = ["deepseek", "mistral", "opencode-zen", "opencode-go"];

type Phase = "asleep" | "awake" | "refused";

function AsleepScene() {
  return (
    <>
      <Sheet left={66} top={120} rotate={-6} />
      <At left={226} top={104} className="onb-breathe">
        <Plume mood="sleep" />
      </At>
      <span className="onb-zz z-[7] text-xl" style={{ left: 380, top: 140 }}>z</span>
      <span className="onb-zz z-[7] text-[15px]" style={{ left: 390, top: 130, animationDelay: "1s" }}>z</span>
      <span className="onb-zz z-[7] text-2xl" style={{ left: 374, top: 146, animationDelay: "2s" }}>Z</span>
    </>
  );
}

function AwakeScene({ firstName }: { firstName: string }) {
  return (
    <>
      <Sheet left={66} top={120} rotate={-6} />
      <At left={226} top={104} className="onb-hop">
        <Plume mood="happy" />
      </At>
      <Bubble left={196} top={34}>{firstName ? `Salut ${firstName} !` : "Salut !"}</Bubble>
    </>
  );
}

function RefusedScene() {
  return (
    <>
      <Sheet left={66} top={120} rotate={-6} />
      <At left={226} top={104} className="onb-tilt">
        <Plume mood="puzzled" />
      </At>
      <Bubble left={260} top={40}>hmm… ?</Bubble>
    </>
  );
}

export function AiStep({
  tabs,
  label,
  firstName,
  configured,
  savedProvider,
}: {
  tabs: FolderTab[];
  label: string;
  firstName: string;
  /** A key that already works (saved earlier, or the instance's own). */
  configured: boolean;
  savedProvider: AiProviderId;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>(configured ? "awake" : "asleep");
  const [provider, setProvider] = useState<AiProviderId>(CHOICES.includes(savedProvider) ? savedProvider : "deepseek");
  const [apiKey, setApiKey] = useState("");
  const [refusal, setRefusal] = useState<{ title: string; detail: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const spec = AI_PROVIDERS[provider];

  const wake = () => {
    startTransition(async () => {
      const result = await checkAiKey({ provider, apiKey });
      if (!result.ok) {
        setRefusal({ title: result.title, detail: result.detail });
        setPhase("refused");
        return;
      }
      try {
        await saveAiConfig({ provider, apiKey });
        setPhase("awake");
        router.refresh();
      } catch (error) {
        setRefusal({ title: "Clé non enregistrée", detail: error instanceof Error ? error.message : "Réessaie dans un instant." });
        setPhase("refused");
      }
    });
  };

  const scene = phase === "awake" ? <AwakeScene firstName={firstName} /> : phase === "refused" ? <RefusedScene /> : <AsleepScene />;

  return (
    <JourneyFrame tabs={phase === "awake" ? tabs.map((tab, index) => (index === 1 ? { ...tab, state: "done" } : tab)) : tabs} label={label} scene={scene}>
      {phase === "awake" ? (
        <>
          <FrameTitle>
            Plume est
            <br />
            réveillée.
          </FrameTitle>
          <FrameLead>Ta clé reste dans ton compte. Tu peux la changer ou la supprimer dans les paramètres.</FrameLead>
          <Button size="lg" onClick={() => router.push("/bienvenue")}>
            On continue !
          </Button>
        </>
      ) : (
        <>
          {phase === "refused" && refusal ? (
            <>
              <FrameTitle>{refusal.title}.</FrameTitle>
              <FrameLead>{refusal.detail}</FrameLead>
            </>
          ) : (
            <>
              <FrameTitle>
                Réveille ton
                <br />
                assistant.
              </FrameTitle>
              <FrameLead>Plume écrit tes lettres avec ta propre clé IA. Compte quelques centimes par candidature.</FrameLead>
            </>
          )}

          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Fournisseur">
            {CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                role="radio"
                aria-checked={provider === choice}
                onClick={() => setProvider(choice)}
                className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-[13px] font-semibold ${
                  provider === choice ? "border-primary bg-surface text-foreground" : "border-border text-muted-foreground hover:border-border-strong"
                }`}
              >
                {AI_PROVIDERS[choice].label}
                {choice === "deepseek" && <span className="text-[11px] font-bold text-success-foreground">le moins cher</span>}
              </button>
            ))}
          </div>

          {phase === "asleep" && (
            <ol className="mt-5 flex flex-col gap-2.5 text-[15px]">
              <li className="flex items-center gap-2.5">
                <span className="onb-hand w-5 text-2xl text-primary">1</span>
                <a href={spec.helpUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-primary">
                  Ouvre {spec.label} <ExternalLink className="size-3.5" />
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="onb-hand w-5 text-2xl text-primary">2</span>
                Crée une clé API
              </li>
              <li className="flex items-center gap-2.5">
                <span className="onb-hand w-5 text-2xl text-primary">3</span>
                Colle-la ici
              </li>
            </ol>
          )}

          <div className={phase === "refused" ? "onb-shake" : undefined}>
            <input
              aria-label={`Clé API ${spec.label}`}
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={spec.keyPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className={`mt-4 h-[50px] w-full rounded-[14px] border-2 bg-surface px-3.5 font-mono text-sm outline-none focus:border-primary ${
                phase === "refused" ? "border-danger text-danger-foreground" : "border-border"
              }`}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-5">
            <Button size="lg" onClick={wake} disabled={pending || !apiKey.trim()}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />}
              {phase === "refused" ? "Réessayer" : "Réveiller Plume"}
            </Button>
            <Link href="/bienvenue/offre" className="text-sm font-semibold text-primary">
              Je le ferai plus tard
            </Link>
          </div>
        </>
      )}
    </JourneyFrame>
  );
}
