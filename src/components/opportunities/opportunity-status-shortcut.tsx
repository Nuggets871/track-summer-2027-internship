"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markApplicationAsSent } from "@/lib/actions/applications";

/**
 * The most common status change, as the solid action of the page's head:
 * once a candidature is ready ("En préparation"), going to "Envoyée"
 * shouldn't require opening the status list. Hidden entirely once it no
 * longer applies (any other status).
 */
export function OpportunityStatusShortcut({ applicationId, statusKey }: { applicationId: string; statusKey: string }) {
  const [pending, startTransition] = useTransition();

  if (statusKey !== "PREPARING") return null;

  const markAsSent = () => {
    startTransition(async () => {
      await markApplicationAsSent(applicationId);
      toast.success("Candidature marquée comme envoyée");
    });
  };

  return (
    <Button shape="pill" onClick={markAsSent} disabled={pending}>
      <Send /> Marquer comme envoyée
    </Button>
  );
}
