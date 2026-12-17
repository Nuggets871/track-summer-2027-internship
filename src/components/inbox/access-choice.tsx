"use client";

import { Check, KeyRound, ShieldCheck } from "lucide-react";
import type { McpAccess } from "@/lib/mcp/connections";
import { cn } from "@/lib/utils";

/** What each access lets the assistant do, in the words of the person. */
export const ACCESS_LEVELS: Record<McpAccess, { label: string; lead: string; can: string[]; icon: typeof ShieldCheck }> = {
  STANDARD: {
    label: "Accès standard",
    lead: "Il cherche des offres et prépare tes candidatures avec l'IA de Stage Copilot.",
    can: ["Ajoute des offres et des cibles à tes pistes", "Lit ton profil et tes candidatures", "Change un statut, ajoute une note", "Génère CV et lettre avec l'IA de l'app"],
    icon: ShieldCheck,
  },
  FULL: {
    label: "Accès complet",
    lead: "Il gère tout depuis sa propre IA, en plus de l'accès standard.",
    can: [
      "Modifie ton profil et tes préférences",
      "Modifie, supprime ou restaure tes candidatures",
      "Écrit lui-même ton CV et ta lettre",
      "Estime lui-même la compatibilité",
      "Dépose et supprime des documents",
    ],
    icon: KeyRound,
  },
};

/** Never, whatever the access: said once, under the choice. */
export const NEVER_ALLOWED = "Jamais, quel que soit l'accès : ton email, ton mot de passe, ta clé IA, la suppression du compte et ses propres droits.";

export function AccessChoice({ value, onChange, disabled }: { value: McpAccess; onChange: (access: McpAccess) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Accès de l'assistant" className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(ACCESS_LEVELS) as McpAccess[]).map((access) => {
          const { label, lead, can, icon: Icon } = ACCESS_LEVELS[access];
          const selected = value === access;
          return (
            <button
              key={access}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(access)}
              className={cn(
                "flex flex-col gap-2 rounded-[18px] border p-4 text-left transition-all disabled:opacity-50",
                selected ? "border-primary bg-primary-soft/40 shadow-sm" : "border-border bg-surface hover:border-primary/40",
              )}
            >
              <span className="flex items-center gap-2">
                <span className={cn("grid size-8 place-items-center rounded-lg", access === "FULL" ? "bg-warning-soft text-warning-foreground" : "bg-primary-soft text-primary-soft-foreground")}>
                  <Icon className="size-4" />
                </span>
                <span className="flex-1 text-[14px] font-semibold text-foreground">{label}</span>
                <span className={cn("grid size-5 place-items-center rounded-full border", selected ? "border-primary bg-primary text-white" : "border-border")}>
                  {selected && <Check className="size-3" />}
                </span>
              </span>
              <span className="text-[12px] text-muted-foreground">{lead}</span>
              <ul className="flex flex-col gap-1 text-[12px] text-foreground">
                {can.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <Check className="mt-0.5 size-3 shrink-0 text-success" />
                    {item}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
      <p className="text-[12px] text-muted-foreground">{NEVER_ALLOWED}</p>
    </div>
  );
}
