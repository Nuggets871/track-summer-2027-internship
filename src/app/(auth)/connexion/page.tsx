import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { optionalUser } from "@/lib/auth/dal";
import { AuthFrame } from "@/components/auth/auth-frame";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Connexion · Stage Copilot" };

export default async function SignInPage() {
  // A real session, not just the cookie: this page is the one a stale cookie
  // lands on, so sending it away has to be decided from the database.
  if (await optionalUser()) redirect("/");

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
