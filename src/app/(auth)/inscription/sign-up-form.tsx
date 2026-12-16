"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { signUp, type AuthState } from "@/lib/auth/actions";
import { AuthFrame, SignUpScene, SwitchLine } from "@/components/auth/auth-scenes";
import { FrameTitle } from "@/components/onboarding/folder-scene";

const initialState: AuthState = {};
const FIELD = "h-[50px] rounded-[14px] text-[15px]";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, initialState);
  // The folder on the left takes the first name as it is typed.
  const [firstName, setFirstName] = useState("");
  const emailTaken = Boolean(state.fieldErrors?.email?.startsWith("Un compte existe"));

  return (
    <AuthFrame
      complete
      scene={<SignUpScene puzzled={emailTaken} />}
      label={
        <>
          Dossier de {firstName.trim() || "…"}
          {firstName.trim() ? null : <span className="onb-caret" />}
        </>
      }
    >
      <FrameTitle>Ta première candidature, prête en 10 minutes.</FrameTitle>
      <form action={action} className={`flex flex-col gap-4 ${emailTaken ? "onb-shake" : ""}`}>
        {state.error && (
          <p role="alert" className="rounded-[14px] bg-danger-soft px-3.5 py-3 text-sm font-semibold text-danger-foreground">
            {state.error}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="firstName">Prénom</Label>
          <Input
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            required
            autoFocus
            placeholder="Camille"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            className={FIELD}
          />
          {state.fieldErrors?.firstName && <p className="text-[13px] font-medium text-danger-foreground">{state.fieldErrors.firstName}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Adresse email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required placeholder="toi@exemple.com" className={`${FIELD} ${emailTaken ? "border-danger" : ""}`} />
          {state.fieldErrors?.email && (
            <p className="text-[13px] font-medium text-danger-foreground">
              {state.fieldErrors.email}{" "}
              {emailTaken && (
                <Link href="/connexion" className="font-bold underline">
                  Te connecter ?
                </Link>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Mot de passe</Label>
          <PasswordInput id="password" name="password" autoComplete="new-password" required withLabel placeholder="8 caractères minimum" className={FIELD} />
          {state.fieldErrors?.password && <p className="text-[13px] font-medium text-danger-foreground">{state.fieldErrors.password}</p>}
        </div>

        <Button type="submit" size="lg" disabled={pending} className="mt-2 h-[52px] w-full text-base">
          {pending ? <Loader2 className="animate-spin" /> : null}
          Créer mon dossier
        </Button>
        <SwitchLine>
          Déjà un compte ? <Link href="/connexion">Se connecter</Link>
        </SwitchLine>
      </form>
    </AuthFrame>
  );
}
