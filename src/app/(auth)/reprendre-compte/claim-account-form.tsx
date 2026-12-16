"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { claimLegacyAccount } from "@/lib/auth/legacy";
import type { AuthState } from "@/lib/auth/actions";
import { AuthFrame, ClaimScene, SwitchLine } from "@/components/auth/auth-scenes";
import { FrameLead, FrameTitle } from "@/components/onboarding/folder-scene";

const initialState: AuthState = {};

/**
 * One-time screen for the account carried over from the single-user version:
 * it never had a password, so its owner sets one here.
 */
export function ClaimAccountForm() {
  const [state, action, pending] = useActionState(claimLegacyAccount, initialState);

  return (
    <AuthFrame scene={<ClaimScene />}>
      <FrameTitle>Ton ancien dossier t&apos;attend.</FrameTitle>
      <FrameLead>Il date de l&apos;ancienne version, sans mot de passe : choisis-en un pour le reprendre.</FrameLead>
      <form action={action} className="flex flex-col gap-4">
        {state.error && (
          <p role="alert" className="rounded-[14px] bg-danger-soft px-3.5 py-3 text-sm font-semibold text-danger-foreground">
            {state.error}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Adresse du compte</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus className="h-[50px] rounded-[14px] text-[15px]" />
          {state.fieldErrors?.email && <p className="text-[13px] font-medium text-danger-foreground">{state.fieldErrors.email}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Mot de passe</Label>
          <PasswordInput id="password" name="password" autoComplete="new-password" required withLabel placeholder="8 caractères minimum" className="h-[50px] rounded-[14px] text-[15px]" />
          {state.fieldErrors?.password && <p className="text-[13px] font-medium text-danger-foreground">{state.fieldErrors.password}</p>}
        </div>

        <Button type="submit" size="lg" disabled={pending} className="mt-2 h-[52px] w-full text-base">
          {pending ? <Loader2 className="animate-spin" /> : null}
          Reprendre mon dossier
        </Button>
        <SwitchLine>
          <Link href="/connexion">Retour à la connexion</Link>
        </SwitchLine>
      </form>
    </AuthFrame>
  );
}
