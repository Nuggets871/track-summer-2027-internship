"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcw, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { restoreApplication, purgeApplication, purgeTrash } from "@/lib/actions/applications";

export type TrashedApplication = {
  id: string;
  title: string;
  companyName: string;
  deletedAt: Date | null;
};

export function TrashPanel({ items }: { items: TrashedApplication[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { confirm, confirmDialog } = useConfirm();

  if (items.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Corbeille</CardTitle>
        <CardDescription>Les candidatures supprimées restent récupérables ici tant que tu ne les effaces pas définitivement.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col">
        {items.map((item) => (
          <div key={item.id} className="flex min-h-11 items-center justify-between gap-3 border-t border-border py-2 text-[14px] first:border-t-0">
            <span className="min-w-0 truncate text-foreground">
              <span className="font-semibold">{item.companyName}</span> · {item.title}
              {item.deletedAt && <span className="ml-2 text-xs text-muted-foreground">supprimée le {new Date(item.deletedAt).toLocaleDateString("fr-FR")}</span>}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <Button size="sm" variant="soft" shape="pill" disabled={pending} onClick={() => startTransition(async () => { await restoreApplication(item.id); toast.success("Candidature restaurée"); router.refresh(); })}>
                <RotateCcw className="size-3.5" /> Restaurer
              </Button>
              <Button size="icon" variant="ghost" disabled={pending} aria-label="Supprimer définitivement" onClick={() => startTransition(async () => { await purgeApplication(item.id); router.refresh(); })}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        ))}
        <div className="flex justify-end border-t border-border pt-4">
          <Button
            size="sm"
            shape="pill"
            variant="destructive"
            disabled={pending}
            onClick={async () => {
              if (!(await confirm({ message: "Vider la corbeille ? Cette action est irréversible.", confirmLabel: "Vider la corbeille" }))) return;
              startTransition(async () => {
                await purgeTrash();
                toast.success("Corbeille vidée");
                router.refresh();
              });
            }}
          >
            Vider la corbeille
          </Button>
        </div>
      </CardContent>
      {confirmDialog}
    </Card>
  );
}
