"use client";

import { useRef, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Download, Upload, Trash2, DatabaseBackup } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { exportFullBackup, importFullBackup, clearDemoData } from "@/lib/actions/backup";

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** showDemoData: the demo data exists in development only (see demo-data.ts). */
export function DataBackupPanel({ showDemoData }: { showDemoData: boolean }) {
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { confirm, confirmDialog } = useConfirm();

  const handleExport = () => {
    startTransition(async () => {
      const json = await exportFullBackup();
      downloadText(`backup-${new Date().toISOString().slice(0, 10)}.json`, json, "application/json");
      toast.success("Backup téléchargé");
    });
  };

  const handleImportFile = async (file: File) => {
    if (!(await confirm({ message: "Importer ce backup va REMPLACER toutes les données actuelles. Continuer ?", confirmLabel: "Importer" }))) return;
    const reader = new FileReader();
    reader.onload = () => {
      startTransition(async () => {
        try {
          await importFullBackup(reader.result as string);
          toast.success("Backup restauré");
        } catch {
          toast.error("Fichier de backup invalide");
        }
      });
    };
    reader.readAsText(file);
  };

  const handleClearDemo = async () => {
    if (!(await confirm({ message: "Supprimer toutes les données de démonstration ? Cette action est irréversible.", confirmLabel: "Supprimer" }))) return;
    startTransition(async () => {
      await clearDemoData();
      toast.success("Données de démonstration supprimées");
    });
  };

  return (
    // One panel, a line per tool: each says what it does and carries its
    // action, the irreversible one last and in red.
    <Card>
      <CardHeader>
        <CardTitle>Tes données</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col pt-2">
        <DataLine
          title="Backup complet"
          description="Exporte ou restaure tes données au format JSON. La clé API IA n'est jamais incluse dans le fichier et une importation ne la remplace pas."
        >
          <Button variant="soft" shape="pill" size="sm" onClick={handleExport} disabled={pending}>
            <Download /> Exporter tout (JSON)
          </Button>
          <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && handleImportFile(e.target.files[0])} />
          <Button variant="secondary" shape="pill" size="sm" onClick={() => fileInputRef.current?.click()} disabled={pending}>
            <Upload /> Importer un backup
          </Button>
        </DataLine>
        <DataLine
          title="Export CSV des candidatures"
          description={
            <>
              Disponible directement depuis la page{" "}
              <Link href="/opportunities" className="text-primary hover:underline">
                Candidatures
              </Link>
              .
            </>
          }
        >
          <DatabaseBackup className="size-4 text-display-accent" aria-hidden />
        </DataLine>
        {showDemoData && (
          <DataLine title="Données de démonstration" description="Les candidatures, entreprises, contacts et tâches d'exemple sont marquées comme telles.">
            <Button variant="destructive" shape="pill" size="sm" onClick={handleClearDemo} disabled={pending}>
              <Trash2 /> Supprimer les données de démo
            </Button>
          </DataLine>
        )}
      </CardContent>
      {confirmDialog}
    </Card>
  );
}

function DataLine({ title, description, children }: { title: string; description: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between md:gap-6">
      <div className="min-w-0 max-w-xl">
        <p className="text-[14px] font-semibold text-foreground">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
