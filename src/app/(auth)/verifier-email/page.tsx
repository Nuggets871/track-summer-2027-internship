import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/components/auth/auth-frame";
import { verifyEmail } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Confirmation d'adresse · Stage Copilot" };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verifier-email">) {
  const { token } = await searchParams;
  const ok = typeof token === "string" && token.length > 0 ? await verifyEmail(token) : false;

  return (
    <AuthFrame>
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-2xl font-bold tracking-tight">{ok ? "Adresse confirmée" : "Lien invalide"}</h1>
        <p className="text-[13px] text-muted-foreground">
          {ok
            ? "Merci, votre adresse est vérifiée. Vous pouvez reprendre votre recherche."
            : "Ce lien a expiré ou a déjà servi. Vous pouvez en demander un nouveau depuis vos paramètres."}
        </p>
        <Button asChild size="lg" className="mt-2 w-full">
          <Link href={ok ? "/" : "/connexion"}>{ok ? "Continuer" : "Se connecter"}</Link>
        </Button>
      </div>
    </AuthFrame>
  );
}
