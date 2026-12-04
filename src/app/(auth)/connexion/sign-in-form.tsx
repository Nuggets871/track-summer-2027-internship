"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { signIn, type AuthState } from "@/lib/auth/actions";

const initialState: AuthState = {};

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-foreground">
          {state.error}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Adresse email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus placeholder="vous@exemple.com" />
        {state.fieldErrors?.email && <p className="text-[12px] text-danger">{state.fieldErrors.email}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="password">Mot de passe</Label>
          <Link href="/mot-de-passe-oublie" className="text-[12px] font-medium text-primary hover:underline">
            Oublié ?
          </Link>
        </div>
        <PasswordInput id="password" name="password" autoComplete="current-password" required withLabel />
        {state.fieldErrors?.password && <p className="text-[12px] text-danger">{state.fieldErrors.password}</p>}
      </div>

      <Button type="submit" size="lg" disabled={pending} className="mt-1">
        {pending ? (
          <>
            <Loader2 className="animate-spin" /> Connexion...
          </>
        ) : (
          "Se connecter"
        )}
      </Button>

      <p className="text-center text-[13px] text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link href="/inscription" className="font-semibold text-primary hover:underline">
          Créer un compte
        </Link>
      </p>
    </form>
  );
}
