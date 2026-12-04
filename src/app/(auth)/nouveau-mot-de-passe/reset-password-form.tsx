"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { resetPassword, type AuthState } from "@/lib/auth/actions";

const initialState: AuthState = {};

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />

      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-foreground">
          {state.error}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Nouveau mot de passe</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required autoFocus withLabel />
        <p className="text-[12px] text-muted-foreground">8 caractères minimum.</p>
        {state.fieldErrors?.password && <p className="text-[12px] text-danger">{state.fieldErrors.password}</p>}
      </div>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="animate-spin" /> Enregistrement...
          </>
        ) : (
          "Enregistrer"
        )}
      </Button>

      <Link href="/connexion" className="text-center text-[13px] font-medium text-muted-foreground hover:text-foreground">
        Retour à la connexion
      </Link>
    </form>
  );
}
