import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth/auth-frame";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Connexion · Stage Copilot" };

export default function SignInPage() {
  return (
    <AuthFrame>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Content de vous revoir</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Reprenez là où vous en étiez.</p>
        </div>
        <SignInForm />
      </div>
    </AuthFrame>
  );
}
