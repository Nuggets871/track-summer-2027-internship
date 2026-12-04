import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { optionalUser } from "@/lib/auth/dal";
import { AuthFrame } from "@/components/auth/auth-frame";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Créer un compte · Stage Copilot" };

export default async function SignUpPage() {
  // A real session, not just the cookie: this page is the one a stale cookie
  // lands on, so sending it away has to be decided from the database.
  if (await optionalUser()) redirect("/");

  return (
    <AuthFrame>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Votre recherche, au même endroit</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Vos candidatures, vos documents et votre progression, dans un espace qui n&apos;appartient qu&apos;à vous.
          </p>
        </div>
        <SignUpForm />
      </div>
    </AuthFrame>
  );
}
