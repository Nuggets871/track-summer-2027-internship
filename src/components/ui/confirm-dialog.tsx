"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type ConfirmOptions = {
  /** The sentence the person answers: what is about to happen. */
  message: string;
  /** Short heading. Defaults to a neutral one, the message carries the meaning. */
  title?: string;
  /** Label of the confirming button, ideally the verb of the action. */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive styling by default: confirmations exist for irreversible actions. */
  destructive?: boolean;
};

const DEFAULT_TITLE = "Confirmer l'action";

/**
 * A confirmation built on the app's own Dialog, in place of the browser's
 * native `confirm()`. Controlled: use it directly when the state lives in the
 * caller, or go through `useConfirm` for the usual "ask, then continue" flow.
 * Leaving the dialog any other way than the confirm button (Escape, click
 * outside, cross, cancel) counts as a refusal.
 */
export function ConfirmDialog({
  open,
  message,
  title = DEFAULT_TITLE,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  destructive = true,
  onResolve,
}: ConfirmOptions & {
  open: boolean;
  onResolve: (accepted: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onResolve(false)}>
      <DialogContent size="sm" showClose={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody className="pb-4">
          <DialogDescription>{message}</DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onResolve(false)}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={() => onResolve(true)}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Promise-based confirmation, a drop-in for `if (!confirm(text)) return;`:
 *
 *   const { confirm, confirmDialog } = useConfirm();
 *   if (!(await confirm({ message: "...", confirmLabel: "Supprimer" }))) return;
 *   ...
 *   return <>{...}{confirmDialog}</>;
 *
 * `confirmDialog` must be rendered once by the component that calls the hook.
 * A second `confirm()` while one is open refuses the first.
 */
export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; confirmDialog: ReactNode } {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((accepted: boolean) => void) | null>(null);

  const resolve = useCallback((accepted: boolean) => {
    resolverRef.current?.(accepted);
    resolverRef.current = null;
    setOptions(null);
  }, []);

  const confirm = useCallback((next: ConfirmOptions) => {
    resolverRef.current?.(false);
    return new Promise<boolean>((resolvePromise) => {
      resolverRef.current = resolvePromise;
      setOptions(next);
    });
  }, []);

  const confirmDialog = <ConfirmDialog open={options !== null} message="" {...options} onResolve={resolve} />;

  return { confirm, confirmDialog };
}
