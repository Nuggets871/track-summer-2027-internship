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

const initialState: AuthState = {};

/**
 * One-time screen for the account carried over from the single-user version:
 * it never had a password, so its owner sets one here.
 */
export function ClaimAccountForm() {
  const [state, action, pending] = useActionState(claimLegacyAccount, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-foreground">
          {state.error}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Adresse du compte existant</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
        {state.fieldErrors?.email && <p className="text-[12px] text-danger">{state.fieldErrors.email}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Choisissez un mot de passe</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required withLabel />
        <p className="text-[12px] text-muted-foreground">8 caractères minimum.</p>
        {state.fieldErrors?.password && <p className="text-[12px] text-danger">{state.fieldErrors.password}</p>}
      </div>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="animate-spin" /> Reprise...
          </>
        ) : (
          "Reprendre mon compte"
        )}
      </Button>

      <Link href="/connexion" className="text-center text-[13px] font-medium text-muted-foreground hover:text-foreground">
        Retour à la connexion
      </Link>
    </form>
  );
}
