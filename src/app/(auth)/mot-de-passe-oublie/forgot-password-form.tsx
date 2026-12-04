"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset, type AuthState } from "@/lib/auth/actions";

const initialState: AuthState = {};

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-foreground">
          {state.error}
        </p>
      )}

      {state.notice && (
        <p role="status" className="rounded-xl bg-primary-soft px-3 py-2 text-[13px] font-medium text-primary-soft-foreground">
          {state.notice}
        </p>
      )}

      {state.fallbackLink && (
        <div className="rounded-xl border border-dashed border-border-strong bg-surface-muted px-3 py-2.5">
          <p className="text-[12px] text-muted-foreground">
            L&apos;envoi d&apos;emails n&apos;est pas encore configuré. Ouvrez le lien directement :
          </p>
          <a href={state.fallbackLink.url} className="mt-1 inline-block text-[13px] font-semibold text-primary hover:underline">
            {state.fallbackLink.label}
          </a>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Adresse email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus placeholder="vous@exemple.com" />
        {state.fieldErrors?.email && <p className="text-[12px] text-danger">{state.fieldErrors.email}</p>}
      </div>

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="animate-spin" /> Envoi...
          </>
        ) : (
          "Recevoir un lien"
        )}
      </Button>

      <Link href="/connexion" className="text-center text-[13px] font-medium text-muted-foreground hover:text-foreground">
        Retour à la connexion
      </Link>
    </form>
  );
}
