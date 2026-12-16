"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { claimLegacyAccount } from "@/lib/auth/legacy";
import type { AuthState } from "@/lib/auth/actions";
import { AuthFrame, ClaimScene, NoMailScene, SentScene, SwitchLine } from "@/components/auth/auth-scenes";
import { FrameLead, FrameTitle } from "@/components/onboarding/folder-scene";

const initialState: AuthState = {};

/**
 * One-time screen for the account carried over from the single-user version:
 * it never had a password. Its owner asks for a link, sent to the account's
 * address, and chooses the password on the page it opens.
 */
export function ClaimAccountForm() {
  const [state, action, pending] = useActionState(claimLegacyAccount, initialState);

  // Development only: no mail could leave, the link is handed over on screen.
  if (state.fallbackLink) {
    return (
      <AuthFrame scene={<NoMailScene />}>
        <FrameTitle>Pas de facteur ici.</FrameTitle>
        <FrameLead>L&apos;envoi d&apos;emails n&apos;est pas configuré sur cette instance de développement : ouvre le lien directement.</FrameLead>
        <div className="flex flex-col gap-4">
          <Button asChild size="lg" className="h-[52px] w-full text-base">
            <a href={state.fallbackLink.url}>{state.fallbackLink.label}</a>
          </Button>
          <SwitchLine>
            <Link href="/connexion">Retour à la connexion</Link>
          </SwitchLine>
        </div>
      </AuthFrame>
    );
  }

  if (state.notice) {
    return (
      <AuthFrame scene={<SentScene />}>
        <FrameTitle>
          Regarde ta
          <br />
          boîte mail.
        </FrameTitle>
        <FrameLead>{state.notice}</FrameLead>
        <SwitchLine>
          <Link href="/connexion">Retour à la connexion</Link>
        </SwitchLine>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame scene={<ClaimScene />}>
      <FrameTitle>Ton ancien dossier t&apos;attend.</FrameTitle>
      <FrameLead>Il date de l&apos;ancienne version, sans mot de passe. Un lien va partir à son adresse pour que tu en choisisses un.</FrameLead>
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

        <Button type="submit" size="lg" disabled={pending} className="mt-2 h-[52px] w-full text-base">
          {pending ? <Loader2 className="animate-spin" /> : null}
          Recevoir le lien
        </Button>
        <SwitchLine>
          <Link href="/connexion">Retour à la connexion</Link>
        </SwitchLine>
      </form>
    </AuthFrame>
  );
}
