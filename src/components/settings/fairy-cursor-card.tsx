"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { saveFairyCursor } from "@/lib/actions/theme";

/** Puts the fairy on the page at once, before the save comes back. */
function applyFairyCursor(enabled: boolean) {
  if (enabled) document.documentElement.dataset.cursor = "fee";
  else delete document.documentElement.dataset.cursor;
}

/**
 * The fairy cursor: a little fairy takes the place of the mouse pointer, her
 * wand on what she points at, a few sparkles when she clicks. Only with a
 * mouse: a touch screen has no pointer to replace.
 */
export function FairyCursorCard({ initial }: { initial: boolean }) {
  const router = useRouter();
  const switchId = useId();
  const [enabled, setEnabled] = useState(initial);
  const [pending, startTransition] = useTransition();

  const toggle = (next: boolean) => {
    setEnabled(next);
    applyFairyCursor(next);
    startTransition(async () => {
      try {
        await saveFairyCursor(next);
        router.refresh();
      } catch {
        setEnabled(!next);
        applyFairyCursor(!next);
        toast.error("Réglage non enregistré, réessaie.");
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Curseur</CardTitle>
        <CardDescription>Une petite fée remplace la souris : c&apos;est sa baguette qui clique.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- the cursor file itself, shown as it will look */}
          <img src="/cursors/fee.svg" alt="" width={48} height={48} className="shrink-0" />
          <label htmlFor={switchId} className="flex-1 text-[14px] text-foreground">
            Curseur fée
          </label>
          <Switch id={switchId} checked={enabled} onCheckedChange={toggle} disabled={pending} aria-label="Curseur fée" />
        </div>
      </CardContent>
    </Card>
  );
}
