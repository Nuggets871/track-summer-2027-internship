"use client";

import { useRouter } from "next/navigation";
import { FileUp, WandSparkles } from "lucide-react";
import { CvButton, useCvImport } from "@/components/profile/cv-import-panel";

/**
 * The CV import, offered twice on the profile page: the page header says a CV
 * can fill everything at once, and the form's own bar lets a person who has
 * already started typing bring in their experiences without leaving the screen.
 *
 * `destination` distinguishes the two after the import: the header goes back
 * to the page (which opens on the first part worth a look), the form bar only
 * reloads the form in place so the current part and its scroll position stay.
 */
export function CvEntryButton({
  hasCv,
  parsedAt,
  destination = "page",
  variant = "soft",
}: {
  hasCv: boolean;
  parsedAt: Date | null;
  destination?: "page" | "inPlace";
  variant?: "soft" | "plain";
}) {
  const router = useRouter();
  const cv = useCvImport({
    onFilled: destination === "page" ? () => router.replace("/profile?fromCv=1") : () => router.refresh(),
  });

  return (
    <CvButton
      cv={cv}
      icon={destination === "page" ? FileUp : WandSparkles}
      variant={variant}
      label={hasCv ? "Mettre à jour depuis mon CV" : "Remplir depuis mon CV"}
      title={parsedAt ? `CV lu le ${parsedAt.toLocaleDateString("fr-FR")}. PDF, DOCX ou TXT, 10 Mo maximum.` : "PDF, DOCX ou TXT, 10 Mo maximum."}
    />
  );
}
