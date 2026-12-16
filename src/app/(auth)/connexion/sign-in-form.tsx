"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { signIn, type AuthState } from "@/lib/auth/actions";
import { AuthFrame, SignInScene, SwitchLine } from "@/components/auth/auth-scenes";
import { FrameTitle } from "@/components/onboarding/folder-scene";

const initialState: AuthState = {};
const FIELD = "h-[50px] rounded-[14px] text-[15px]";

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, initialState);
  // Plume covers its eyes while the password field has the focus.
  const [hiding, setHiding] = useState(false);
  const refused = Boolean(state.error);

  return (
    <AuthFrame scene={<SignInScene mood={hiding ? "hide" : refused ? "puzzled" : "hello"} />}>
      <FrameTitle>
        Content de
        <br />
        te revoir.
      </FrameTitle>
      <form action={action} className={`flex flex-col gap-4 ${refused ? "onb-shake" : ""}`}>
        {state.error && (
          <p role="alert" className="rounded-[14px] bg-danger-soft px-3.5 py-3 text-sm font-semibold text-danger-foreground">
            {state.error}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Adresse email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus placeholder="toi@exemple.com" className={FIELD} />
          {state.fieldErrors?.email && <p className="text-[13px] font-medium text-danger-foreground">{state.fieldErrors.email}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="password">Mot de passe</Label>
            <Link href="/mot-de-passe-oublie" className="text-[13px] font-bold text-primary">
              Oublié ?
            </Link>
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            withLabel
            onFocus={() => setHiding(true)}
            onBlur={() => setHiding(false)}
            className={`${FIELD} ${refused ? "border-danger" : ""}`}
          />
          {state.fieldErrors?.password && <p className="text-[13px] font-medium text-danger-foreground">{state.fieldErrors.password}</p>}
        </div>

        <Button type="submit" size="lg" disabled={pending} className="mt-2 h-[52px] w-full text-base">
          {pending ? <Loader2 className="animate-spin" /> : null}
          Se connecter
        </Button>
        <SwitchLine>
          Pas encore de compte ? <Link href="/inscription">Créer un compte</Link>
        </SwitchLine>
      </form>
    </AuthFrame>
  );
}
