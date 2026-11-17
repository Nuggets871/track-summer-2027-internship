import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/components/auth/auth-frame";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Nouveau mot de passe · Stage Copilot" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/nouveau-mot-de-passe">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";

  if (!value) {
    return (
      <div className="flex flex-col gap-4 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Lien incomplet</h1>
        <p className="text-[13px] text-muted-foreground">Ce lien ne contient pas de jeton. Demandez-en un nouveau.</p>
        <Link href="/mot-de-passe-oublie" className="text-[13px] font-semibold text-primary hover:underline">
          Demander un nouveau lien
        </Link>
      </div>
    );
  }

  return (
    <AuthFrame>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Choisissez un nouveau mot de passe</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Vos autres appareils seront déconnectés.</p>
        </div>
        <ResetPasswordForm token={value} />
      </div>
    </AuthFrame>
  );
}
