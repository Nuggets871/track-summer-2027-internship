"use client";

import { RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { TemplateParagraphEdit } from "@/lib/docx-template";

function isChanged(edit: TemplateParagraphEdit): boolean {
  return edit.segments === null || edit.segments.join("\u0000") !== edit.original.join("\u0000");
}

/** The words of a line as read on screen: a tab or a change of formatting
 * between two words gets a visible gap, as it has one in the file. */
function readable(segments: string[]): string {
  return segments.filter((segment) => segment.length > 0).reduce((line, segment) => (line && !/\s$/.test(line) && !/^\s/.test(segment) ? `${line}   ${segment}` : line + segment), "");
}

/** The number of lines the AI or the candidate changed. */
export function countTemplateChanges(edits: TemplateParagraphEdit[]): number {
  return edits.filter(isChanged).length;
}

/**
 * The CV written into the candidate's Word model, line by line. Its layout
 * lives in the file, so this shows the words only: what changed is marked,
 * with the original under it, and a line taken out can be put back.
 */
export function CvTemplateEditor({
  edits,
  editing,
  onChange,
}: {
  edits: TemplateParagraphEdit[];
  editing: boolean;
  onChange: (next: TemplateParagraphEdit[]) => void;
}) {
  const update = (id: number, segments: string[] | null) => onChange(edits.map((edit) => (edit.id === id ? { ...edit, segments } : edit)));

  return (
    <ol className="flex flex-col gap-1">
      {edits.map((edit) => {
        const changed = isChanged(edit);
        if (edit.segments === null) {
          return (
            <li key={edit.id} className="flex items-center gap-2 rounded-[12px] px-3 py-1.5 text-[13px] text-subtle-foreground">
              <span className="min-w-0 flex-1 truncate whitespace-pre line-through">{readable(edit.original)}</span>
              <Button size="sm" variant="ghost" onClick={() => update(edit.id, edit.original)}>
                <Undo2 className="size-3.5" /> Remettre
              </Button>
            </li>
          );
        }
        const segments = edit.segments;
        return (
          <li key={edit.id} className={cn("group rounded-[12px] px-3 py-1.5", changed && "bg-primary-soft/45")}>
            {editing ? (
              <div className="flex items-center gap-1.5">
                {segments.map((segment, index) => (
                  <Input
                    key={index}
                    value={segment}
                    aria-label={`Ligne ${edit.id}, partie ${index + 1}`}
                    className="h-8 min-w-0 flex-1 text-[13px]"
                    onChange={(event) => update(edit.id, segments.map((value, position) => (position === index ? event.target.value : value)))}
                  />
                ))}
                {changed && (
                  <Button size="sm" variant="ghost" aria-label="Revenir au texte de ton modèle" onClick={() => update(edit.id, edit.original)}>
                    <RotateCcw className="size-3.5" />
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => update(edit.id, null)}>
                  Retirer
                </Button>
              </div>
            ) : (
              <>
                <p className="whitespace-pre-wrap text-[14px] leading-snug">{readable(segments)}</p>
                {changed && <p className="mt-0.5 whitespace-pre-wrap text-[12px] leading-snug text-subtle-foreground line-through">{readable(edit.original)}</p>}
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
