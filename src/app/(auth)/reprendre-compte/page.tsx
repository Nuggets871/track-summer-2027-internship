import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth/auth-frame";
import { ClaimAccountForm } from "./claim-account-form";

export const metadata: Metadata = { title: "Reprendre mon compte · Stage Copilot" };

export default function ClaimAccountPage() {
  return (
    <AuthFrame>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reprendre mon compte</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Votre compte date de l&apos;ancienne version, sans mot de passe. Définissez-en un pour le reprendre, une seule
            fois.
          </p>
        </div>
        <ClaimAccountForm />
      </div>
    </AuthFrame>
  );
}
