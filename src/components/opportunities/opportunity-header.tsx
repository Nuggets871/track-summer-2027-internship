"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeft, ExternalLink, Trash2 } from "lucide-react";
import type { PipelineStage, Application, Company, Country, City } from "@prisma/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { updateApplicationStatus, deleteApplication } from "@/lib/actions/applications";
import { toast } from "sonner";

type Application_ = Application & { company: Company; country: Country | null; city: City | null; jobAnalysis?: { matchScore: number | null } | null };

/**
 * The head of an application: the post in the display face, the company and
 * the place under it, the status and the match on the right, beside the next
 * step when there is one. The way to the offer and the delete sit quietly
 * under the title.
 */
export function OpportunityHeader({
  application,
  stages,
  action,
}: {
  application: Application_;
  stages: PipelineStage[];
  /** The next step of the application, when one applies. */
  action?: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const location = [application.city?.name, application.country?.name].filter(Boolean).join(", ");

  return (
    <>
      <PageHeader
        above={
          <Link href="/opportunities" className="inline-flex w-fit items-center gap-0.5 text-[13px] text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" /> Candidatures
          </Link>
        }
        title={application.title}
        meta={
          <div className="flex flex-col gap-2.5">
            <p className="text-[15px]">
              <span className="font-semibold text-foreground">{application.company.name}</span>
              {location ? ` · ${location}` : ""}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
              {application.jobUrl && (
                <a href={application.jobUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  <ExternalLink className="size-3.5" /> Voir l&apos;offre originale
                </a>
              )}
              <button className="inline-flex items-center gap-1 text-muted-foreground hover:text-danger" onClick={() => setConfirmOpen(true)} disabled={pending}>
                <Trash2 className="size-3.5" /> Supprimer
              </button>
            </div>
          </div>
        }
        actions={
          <>
            {application.jobAnalysis?.matchScore != null && (
              <Badge variant="primary" className="h-10 px-3.5 text-[13px]">
                Match {application.jobAnalysis.matchScore} %
              </Badge>
            )}
            <Select value={application.statusId} onValueChange={(next) => startTransition(() => updateApplicationStatus(application.id, next))}>
              <SelectTrigger aria-label="Statut" className="w-44 rounded-full bg-surface">
                <SelectValue>{stages.find((stage) => stage.id === application.statusId)?.label}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {stages.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {action}
          </>
        }
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Supprimer cette candidature ?</DialogTitle>
          </DialogHeader>
          <DialogBody className="pb-2 text-sm text-muted-foreground">
            Cette action est définitive et supprimera aussi l&apos;analyse et la lettre de motivation associées.
          </DialogBody>
          <DialogFooter className="pb-5">
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                startTransition(async () => {
                  await deleteApplication(application.id);
                  toast.success("Candidature supprimée");
                  router.push("/opportunities");
                })
              }
            >
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
