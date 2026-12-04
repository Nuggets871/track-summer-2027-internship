import { BarChart3, Briefcase, Clock, MessageSquare, Trophy } from "lucide-react";
import { getStats } from "@/lib/data/stats";
import { Card } from "@/components/ui/card";
import { SectionList } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

export const metadata = { title: "Statistiques · Stage Copilot" };

export const dynamic = "force-dynamic";

/**
 * Where the effort goes, and what comes back.
 *
 * Numbers only, each tied to a decision: is it worth applying more, through
 * which channel, and to which companies. A rate with no denominator is not
 * drawn: "—" says the sample is missing rather than inventing a 0 %.
 */

function Figure({ icon: Icon, label, value, hint }: { icon: typeof BarChart3; label: string; value: string; hint?: string }) {
  return (
    <Card className="flex items-center gap-3 px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[20px] font-bold leading-none tabular-nums">{value}</p>
        <p className="mt-1 truncate text-[12px] text-muted-foreground">{label}</p>
        {hint && <p className="truncate text-[11px] text-subtle-foreground">{hint}</p>}
      </div>
    </Card>
  );
}

function RateBar({ value, tone }: { value: number; tone?: "primary" | "success" }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted" aria-hidden>
      <div className={cn("h-full rounded-full", tone === "success" ? "bg-success" : "bg-primary")} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export default async function StatsPage() {
  const stats = await getStats();
  const { totals } = stats;

  if (totals.all === 0) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-xl font-semibold text-foreground">Statistiques</h1>
        <EmptyState
          icon={BarChart3}
          title="Pas encore de candidature"
          description="Dès que tu ajoutes une opportunité et lui donnes un statut, tes taux de réponse et tes délais apparaissent ici."
        />
      </div>
    );
  }

  const percentText = (value: number | null) => (value === null ? "—" : `${value} %`);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
          <BarChart3 className="size-5 text-primary" /> Statistiques
        </h1>
        <p className="text-sm text-muted-foreground">Ce qui part, ce qui revient, et par quel canal. Sur tes seules candidatures.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Figure icon={Briefcase} label="Envoyées" value={String(totals.sent)} hint={`${totals.all} suivies au total`} />
        <Figure icon={MessageSquare} label="Réponses" value={percentText(stats.responseRate)} hint={`${totals.responses} sur ${totals.sent} envoyées`} />
        <Figure
          icon={Clock}
          label="Délai de réponse"
          value={stats.averageResponseDays === null ? "—" : `${stats.averageResponseDays} j`}
          hint={
            stats.answeredWithinTwoWeeks
              ? `${stats.answeredWithinTwoWeeks.answered} sur ${stats.answeredWithinTwoWeeks.judged} sous 2 semaines`
              : "Pas encore de recul"
          }
        />
        <Figure icon={Trophy} label="Offres" value={String(totals.offers)} hint={`${totals.rejected} refus`} />
      </div>

      <SectionList title="Par canal" count={stats.bySource.length} icon={MessageSquare} description="Où tu trouves les offres, et ce que ça donne.">
        {stats.bySource.length === 0 ? (
          <EmptyState size="sm" icon={MessageSquare} title="Aucune candidature envoyée" description="Les canaux apparaissent dès la première candidature au statut « Envoyée »." />
        ) : (
          <ul className="divide-y divide-border">
            {stats.bySource.map((row) => (
              <li key={row.source} className="flex flex-col gap-1.5 px-4 py-2.5">
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="truncate font-medium">{row.source}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {row.sent} envoyée{row.sent > 1 ? "s" : ""} · {row.responses} réponse{row.responses > 1 ? "s" : ""} ·{" "}
                    <span className="font-semibold text-foreground">{percentText(row.responseRate)}</span>
                  </span>
                </div>
                {row.responseRate !== null && <RateBar value={row.responseRate} tone={row.responseRate >= 25 ? "success" : "primary"} />}
              </li>
            ))}
          </ul>
        )}
      </SectionList>

      <SectionList title="Entreprises qui répondent" count={stats.topCompanies.length} icon={Trophy} description="Là où ton profil est déjà lu.">
        {stats.topCompanies.length === 0 ? (
          <EmptyState size="sm" icon={Trophy} title="Pas encore de réponse" description="Quand une candidature passe à Entretien, Offre ou Refus, l'entreprise apparaît ici." />
        ) : (
          <ul className="divide-y divide-border">
            {stats.topCompanies.map((row) => (
              <li key={row.company} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-[13px]">
                <span className="truncate font-medium">{row.company}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {row.responses} réponse{row.responses > 1 ? "s" : ""} sur {row.sent}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionList>
    </div>
  );
}
