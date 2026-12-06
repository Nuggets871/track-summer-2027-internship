"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { signUp, type AuthState } from "@/lib/auth/actions";

const initialState: AuthState = {};

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-foreground">
          {state.error}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="firstName">Prénom</Label>
        <Input id="firstName" name="firstName" autoComplete="given-name" required autoFocus placeholder="Camille" />
        {state.fieldErrors?.firstName && <p className="text-[12px] text-danger">{state.fieldErrors.firstName}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Adresse email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="toi@exemple.com" />
        {state.fieldErrors?.email && <p className="text-[12px] text-danger">{state.fieldErrors.email}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Mot de passe</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required withLabel />
        <p className="text-[12px] text-muted-foreground">8 caractères minimum.</p>
        {state.fieldErrors?.password && <p className="text-[12px] text-danger">{state.fieldErrors.password}</p>}
      </div>

      <Button type="submit" size="lg" disabled={pending} className="mt-1">
        {pending ? (
          <>
            <Loader2 className="animate-spin" /> Création...
          </>
        ) : (
          "Créer mon compte"
        )}
      </Button>

      <p className="text-center text-[13px] text-muted-foreground">
        Déjà un compte ?{" "}
        <Link href="/connexion" className="font-semibold text-primary hover:underline">
          Se connecter
        </Link>
      </p>
    </form>
  );
}
