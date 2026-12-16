"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Papa from "papaparse";
import { CalendarDays, Download, Upload, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  exportApplicationsCsv,
  exportApplicationsForGoogleSheetsCsv,
  importApplicationsCsv,
} from "@/lib/actions/backup";

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * One entry point for getting data out and in. Three separate buttons at the
 * top of the list competed with the list itself; the formats are a detail of
 * the export, not three different tasks.
 */
export function OpportunitiesCsvActions() {
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const handleExport = () => {
    startTransition(async () => {
      const csv = await exportApplicationsCsv();
      downloadText(`opportunites-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
      toast.success("Export CSV téléchargé");
    });
  };

  const handleGoogleSheetsExport = () => {
    startTransition(async () => {
      try {
        const csv = await exportApplicationsForGoogleSheetsCsv();
        downloadText(`opportunites-sheets-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
        toast.success("Fichier prêt pour Google Sheets");
      } catch {
        toast.error("Export impossible pour le moment.");
      }
    });
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = Papa.parse<Record<string, string>>(String(reader.result), { header: true, skipEmptyLines: true });
      const rows = parsed.data.filter((row) => Object.keys(row).length > 0);
      if (rows.length === 0) {
        toast.error("Aucune ligne exploitable dans ce fichier.");
        return;
      }
      startTransition(async () => {
        try {
          const imported = await importApplicationsCsv(rows);
          toast.success(`${imported} candidature${imported > 1 ? "s" : ""} importée${imported > 1 ? "s" : ""}`);
          router.refresh();
        } catch {
          toast.error("Import CSV impossible · vérifie le format du fichier.");
        }
      });
    };
    reader.readAsText(file);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleImportFile(file);
          e.target.value = "";
        }}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" shape="pill" disabled={pending}>
            <FileSpreadsheet className="size-4" /> Exporter
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Pour France Travail
          </DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href="/api/exports/pdf?kind=recapitulatif" download>
              <Download className="size-4" /> Récapitulatif PDF
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href="/api/exports/excel" download>
              <FileSpreadsheet className="size-4" /> Tableau Excel
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleExport}>
            <Download className="size-4" /> Tableau CSV
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Planning
          </DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <a href="/api/exports/pdf?kind=planning" download>
              <Download className="size-4" /> Semaine en PDF
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href="/api/calendar/ics" download>
              <CalendarDays className="size-4" /> Agenda (.ics)
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleGoogleSheetsExport}>
            <Download className="size-4" /> Version Google Sheets
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => fileInputRef.current?.click()}>
            <Upload className="size-4" /> Importer un CSV
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
