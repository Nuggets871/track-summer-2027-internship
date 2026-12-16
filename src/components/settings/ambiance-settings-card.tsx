"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AMBIANCES, type Ambiance, type AmbianceId } from "@/lib/ambiance";
import { saveAmbiance } from "@/lib/actions/theme";
import { cn } from "@/lib/utils";

/** Dresses the page in the ambiance at once, before the save comes back. */
function applyAmbiance(id: AmbianceId) {
  document.documentElement.dataset.ambiance = id;
}

/** A tiny landscape in the ambiance's colours: ground, scene, action. */
function Swatch({ colors, motif }: { colors: [string, string, string]; motif: Ambiance["motif"] }) {
  const [ground, scene, action] = colors;
  if (motif === "mountain") {
    // A peak pink with the first light, its snow, and the flag on top.
    return (
      <svg viewBox="0 0 120 64" className="block h-16 w-full rounded-xl" aria-hidden>
        <rect width="120" height="64" fill={ground} />
        <path d="M0 50L22 34L38 44L58 26L74 40L120 30V64H0Z" fill="#b7c8d8" />
        <path d="M30 64L78 14L120 56V64Z" fill="#5e7189" />
        <path d="M30 64L78 14L84 40L66 64Z" fill={scene} />
        <path d="M70 22L78 14L88 24L82 23L78 28L74 23Z" fill="#fff4ec" />
        <path d="M78 14V5" stroke="#5a4637" strokeWidth="1.4" />
        <path d="M78.5 5L86 7.5L78.5 10Z" fill={action} />
        <path d="M0 58C30 54 60 60 120 56V64H0Z" fill="#a9c58d" />
      </svg>
    );
  }
  const forest = motif === "forest";
  return (
    <svg viewBox="0 0 120 64" className="block h-16 w-full rounded-xl" aria-hidden>
      <rect width="120" height="64" fill={ground} />
      <path d="M0 48C30 38 70 52 120 40V64H0Z" fill={scene} />
      <circle cx="98" cy="38" r="6" fill={action} />
      <path d="M98 44V52" stroke={action} strokeWidth="2" />
      {forest && (
        <>
          <rect x="0" width="10" height="64" fill="#6f5f56" />
          <rect x="110" width="10" height="64" fill="#6f5f56" />
          <circle cx="10" cy="52" r="5" fill="#86ad5c" />
          <circle cx="110" cy="50" r="5" fill="#86ad5c" />
        </>
      )}
    </svg>
  );
}

/**
 * The ambiance chooser: the garden, which wears the palette below, or one of
 * the scenes with their own colours. The page changes colour on the spot; the scene and
 * the trunks come with the next render, which saving asks for.
 */
export function AmbianceSettingsCard({ current }: { current: AmbianceId }) {
  const router = useRouter();
  const [selected, setSelected] = useState<AmbianceId>(current);
  const [pending, startTransition] = useTransition();

  const choose = (id: AmbianceId) => {
    setSelected(id);
    applyAmbiance(id);
    startTransition(async () => {
      await saveAmbiance(id);
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ambiance</CardTitle>
        <CardDescription>
          Le décor de l&apos;application et la scène de l&apos;accueil. La jardinière suit ta couleur et ta luminosité ; les autres
          ambiances ont les leurs.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Ambiance" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {AMBIANCES.map((ambiance) => {
            const active = ambiance.id === selected;
            return (
              <button
                key={ambiance.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={pending && !active}
                onClick={() => choose(ambiance.id)}
                className={cn(
                  "flex flex-col gap-2.5 rounded-2xl border p-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                  active ? "border-primary bg-primary-soft/50" : "border-border hover:border-border-strong hover:bg-surface-hover",
                )}
              >
                <Swatch colors={ambiance.swatch} motif={ambiance.motif} />
                <span className="flex items-start justify-between gap-2 px-1 pb-1">
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold">{ambiance.label}</span>
                    <span className="block text-[12px] leading-snug text-muted-foreground">{ambiance.mood}</span>
                  </span>
                  {active && <Check className="mt-0.5 size-4 shrink-0 text-primary" />}
                </span>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
