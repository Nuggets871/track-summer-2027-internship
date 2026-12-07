import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { optionalUser } from "@/lib/auth/dal";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Connexion · Stage Copilot" };

export default async function SignInPage() {
  // A real session, not just the cookie: this page is the one a stale cookie
  // lands on, so sending it away has to be decided from the database.
  if (await optionalUser()) redirect("/");
  return <SignInForm />;
}
