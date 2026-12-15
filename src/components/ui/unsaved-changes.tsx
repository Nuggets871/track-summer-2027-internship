"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Hint } from "@/components/ui/tooltip";
import { registerLeaveGuard } from "@/lib/leave-guard";

/** The part of the Navigation API used here (Chromium only for now). */
type NavigateEvent = Event & { navigationType: string; cancelable: boolean; destination: { key: string } };
type NavigationLike = EventTarget & { traverseTo: (key: string) => unknown };

/**
 * While `dirty`, anything that would leave the page first asks whether to save:
 * a link of the app, the back and forward buttons, a `whenLeaving()` caller
 * (search palette, CV import). Closing or reloading the tab gets the browser's
 * own warning, the only one a page may show there.
 *
 * Returns the dialog, to render once. `save` resolves to false when it failed:
 * the person then stays, with the error the save already reported.
 */
export function useUnsavedChangesGuard({ dirty, save }: { dirty: boolean; save: () => Promise<boolean> }): ReactNode {
  const router = useRouter();
  const [proceed, setProceed] = useState<(() => void) | null>(null);
  const [saving, setSaving] = useState(false);
  // Set once the person chose to go: the navigation that follows must pass.
  const leaving = useRef(false);
  const saveButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dirty) return;
    leaving.current = false;
    const ask = (next: () => void) => setProceed(() => next);

    const unregister = registerLeaveGuard(ask);

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = "";
    };

    // Capture phase, before the router's own click handler on the link.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      // Another site: the browser's unload warning covers it.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      ask(() => router.push(`${url.pathname}${url.search}${url.hash}`));
    };

    const navigation = (window as unknown as { navigation?: NavigationLike }).navigation;
    const onNavigate = (event: Event) => {
      const navigate = event as NavigateEvent;
      if (leaving.current || navigate.navigationType !== "traverse" || !navigate.cancelable) return;
      navigate.preventDefault();
      ask(() => navigation?.traverseTo(navigate.destination.key));
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      unregister();
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [dirty, router]);

  const go = (next: () => void) => {
    leaving.current = true;
    setProceed(null);
    next();
  };

  const saveThenGo = async () => {
    if (!proceed) return;
    const next = proceed;
    setSaving(true);
    const saved = await save();
    setSaving(false);
    if (saved) go(next);
    else setProceed(null);
  };

  return (
    <Dialog open={proceed !== null} onOpenChange={(open) => !open && !saving && setProceed(null)}>
      <DialogContent
        size="md"
        showClose={false}
        className="rounded-2xl p-7 pt-6"
        // Focus the answer most people want, not the cross (whose tooltip
        // would open at once).
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          saveButton.current?.focus();
        }}
      >
        <Hint label="Rester sur la page" side="right">
          <DialogClose
            disabled={saving}
            aria-label="Rester sur la page"
            className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-full text-subtle-foreground transition-[color,background-color,rotate] duration-200 hover:rotate-90 hover:bg-danger-soft hover:text-danger-foreground focus-visible:rotate-90 focus-visible:bg-danger-soft focus-visible:text-danger-foreground"
          >
            <X className="size-4" />
          </DialogClose>
        </Hint>
        <DialogTitle className="pr-10 text-xl tracking-tight">Enregistrer tes modifications ?</DialogTitle>
        <DialogDescription className="mt-2 text-[14px] leading-relaxed">
          Sans enregistrement, ce que tu viens de modifier sera perdu.
        </DialogDescription>
        <div className="mt-7 flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" className="mr-auto -ml-3 text-danger-foreground hover:bg-danger-soft" disabled={saving} onClick={() => proceed && go(proceed)}>
            Ne pas enregistrer
          </Button>
          <Button ref={saveButton} onClick={saveThenGo} disabled={saving}>
            {saving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
