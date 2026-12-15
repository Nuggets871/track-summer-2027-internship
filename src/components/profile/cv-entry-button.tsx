"use client";

import { useRouter } from "next/navigation";
import { WandSparkles } from "lucide-react";
import { CvButton, useCvImport } from "@/components/profile/cv-import-panel";
import { whenLeaving } from "@/lib/leave-guard";

/**
 * The CV import of the profile page, next to its title. After the import the
 * page reloads on the first part worth a look, with a line saying where the
 * values come from. That reload would drop unsaved edits, so the form is
 * asked first, like for leaving the page.
 */
export function CvEntryButton({ hasCv, parsedAt }: { hasCv: boolean; parsedAt: Date | null }) {
  const router = useRouter();
  const cv = useCvImport({ onFilled: () => router.replace("/profile?fromCv=1") });

  return (
    <CvButton
      cv={{ ...cv, openFilePicker: () => whenLeaving(cv.openFilePicker) }}
      icon={WandSparkles}
      label={hasCv ? "Mettre à jour depuis mon CV" : "Remplir depuis mon CV"}
      title={parsedAt ? `CV lu le ${parsedAt.toLocaleDateString("fr-FR")}. PDF, DOCX ou TXT, 10 Mo maximum.` : "PDF, DOCX ou TXT, 10 Mo maximum."}
    />
  );
}
