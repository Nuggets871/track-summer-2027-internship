import type { Metadata } from "next";
import Link from "next/link";
import { verifyEmail } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { AuthFrame, InvalidLinkScene, VerifiedScene } from "@/components/auth/auth-scenes";
import { FrameLead, FrameTitle } from "@/components/onboarding/folder-scene";

export const metadata: Metadata = { title: "Confirmation d'adresse · Stage Copilot" };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verifier-email">) {
  const { token } = await searchParams;
  const ok = typeof token === "string" && token.length > 0 ? await verifyEmail(token) : false;

  if (ok) {
    return (
      <AuthFrame scene={<VerifiedScene />} confetti>
        <FrameTitle>
          Adresse
          <br />
          confirmée.
        </FrameTitle>
        <Button asChild size="lg" className="h-[52px] w-full text-base">
          <Link href="/">Continuer</Link>
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame scene={<InvalidLinkScene />}>
      <FrameTitle>
        Ce lien ne
        <br />
        marche plus.
      </FrameTitle>
      <FrameLead>Il a expiré ou a déjà servi. Demandes-en un autre depuis tes paramètres.</FrameLead>
      <Button asChild size="lg" className="h-[52px] w-full text-base">
        <Link href="/connexion">Se connecter</Link>
      </Button>
    </AuthFrame>
  );
}
