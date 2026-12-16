import type { Metadata } from "next";
import { ClaimAccountForm } from "./claim-account-form";

export const metadata: Metadata = { title: "Reprendre mon compte · Stage Copilot" };

export default function ClaimAccountPage() {
  return <ClaimAccountForm />;
}
