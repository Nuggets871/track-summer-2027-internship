import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth/auth-frame";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Mot de passe oublié · Stage Copilot" };

export default function ForgotPasswordPage() {
  return (
    <AuthFrame>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Mot de passe oublié</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Indiquez votre adresse, nous vous envoyons un lien.</p>
        </div>
        <ForgotPasswordForm />
      </div>
    </AuthFrame>
  );
}
