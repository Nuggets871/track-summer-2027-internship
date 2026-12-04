import { redirect } from "next/navigation";

/** Old invitation and email links still land on the profile, where the CV can
 * prefill the same editable form used for manual entry. */
export default function WelcomePage() {
  redirect("/profile");
}
