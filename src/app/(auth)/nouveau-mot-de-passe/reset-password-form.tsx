"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { resetPassword, type AuthState } from "@/lib/auth/actions";
import { AuthFrame, ExpiredScene, NewPasswordScene, SwitchLine } from "@/components/auth/auth-scenes";
import { FrameTitle } from "@/components/onboarding/folder-scene";

const initialState: AuthState = {};

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, initialState);

  // The only error without a field is a link that no longer works.
  if (state.error && !state.fieldErrors) {
    return (
      <AuthFrame scene={<ExpiredScene />}>
        <FrameTitle>Ce lien a expiré.</FrameTitle>
        <div className="flex flex-col gap-4">
          <Button asChild size="lg" className="h-[52px] w-full text-base">
            <Link href="/mot-de-passe-oublie">Demander un nouveau lien</Link>
          </Button>
          <SwitchLine>
            <Link href="/connexion">Retour à la connexion</Link>
          </SwitchLine>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame scene={<NewPasswordScene />}>
      <FrameTitle>Choisis un nouveau mot de passe.</FrameTitle>
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="token" value={token} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Nouveau mot de passe</Label>
          <PasswordInput id="password" name="password" autoComplete="new-password" required autoFocus withLabel placeholder="8 caractères minimum" className="h-[50px] rounded-[14px] text-[15px]" />
          <p className="text-[13px] text-muted-foreground">Tes autres appareils seront déconnectés.</p>
          {state.fieldErrors?.password && <p className="text-[13px] font-medium text-danger-foreground">{state.fieldErrors.password}</p>}
        </div>
        <Button type="submit" size="lg" disabled={pending} className="mt-2 h-[52px] w-full text-base">
          {pending ? <Loader2 className="animate-spin" /> : null}
          Enregistrer
        </Button>
      </form>
    </AuthFrame>
  );
}
