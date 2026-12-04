"use client";

import { CalendarDays, Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * The three exports, folded into one control: on a phone, three buttons in the
 * page header pushed the calendar itself below the fold.
 */
export function ExportMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm">
          <Download className="size-4" /> Exporter
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem asChild>
          <a href="/api/exports/pdf?kind=planning">
            <FileText className="size-4" /> Semaine en PDF
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/api/exports/excel">
            <FileSpreadsheet className="size-4" /> Excel
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/api/calendar/ics" download>
            <CalendarDays className="size-4" /> Fichier .ics
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
