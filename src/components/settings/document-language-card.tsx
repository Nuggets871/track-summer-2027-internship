"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { saveDocumentLanguage } from "@/lib/actions/document-language";
import type { DocumentLanguage } from "@/lib/data/settings";

const CHOICES: { value: DocumentLanguage; label: string }[] = [
  { value: "FR", label: "Français" },
  { value: "EN", label: "English" },
];

export function DocumentLanguageCard({ initial }: { initial: DocumentLanguage }) {
  const [language, setLanguage] = useState(initial);
  const [pending, startTransition] = useTransition();

  const choose = (next: DocumentLanguage) => {
    if (next === language) return;
    const previous = language;
    setLanguage(next);
    startTransition(async () => {
      try {
        await saveDocumentLanguage(next);
      } catch {
        setLanguage(previous);
        toast.error("Le choix n'a pas été enregistré. Réessaie.");
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Langue des documents</CardTitle>
        <CardDescription>Celle de chaque nouvelle lettre et de chaque nouveau CV. Tu peux toujours en changer au moment de les créer.</CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Langue des documents" className="flex flex-wrap gap-2">
          {CHOICES.map((choice) => (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={language === choice.value}
              disabled={pending}
              onClick={() => choose(choice.value)}
              className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold transition-colors ${
                language === choice.value ? "border-primary bg-primary-soft text-primary-soft-foreground" : "border-border text-muted-foreground hover:border-border-strong"
              }`}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
