import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AuthFrame, IncompleteScene } from "@/components/auth/auth-scenes";
import { FrameLead, FrameTitle } from "@/components/onboarding/folder-scene";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Nouveau mot de passe · Stage Copilot" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/nouveau-mot-de-passe">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";

  if (!value) {
    return (
      <AuthFrame scene={<IncompleteScene />}>
        <FrameTitle>Ce lien est incomplet.</FrameTitle>
        <FrameLead>Il a dû être coupé en route.</FrameLead>
        <Button asChild size="lg" className="h-[52px] w-full text-base">
          <Link href="/mot-de-passe-oublie">Demander un nouveau lien</Link>
        </Button>
      </AuthFrame>
    );
  }

  return <ResetPasswordForm token={value} />;
}
