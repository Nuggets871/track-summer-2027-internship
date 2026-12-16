import { BarChart3, MessageSquare, Trophy } from "lucide-react";
import { getStats } from "@/lib/data/stats";
import { PageHeader } from "@/components/ui/page-header";
import { SectionList } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

export const metadata = { title: "Bilan" };

export const dynamic = "force-dynamic";

/**
 * Where the effort goes, and what comes back.
 *
 * Numbers only, each tied to a decision: is it worth applying more, through
 * which channel, and to which companies. A rate with no denominator is not
 * drawn: "·" says the sample is missing rather than inventing a 0 %.
 */

/**
 * One figure of the band: the number in the display face, its label under
 * it, and the count that gives it its weight. The first one leads.
 */
function Figure({ label, value, hint, lead = false }: { label: string; value: string; hint?: string; lead?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p
        className={cn(
          "font-display font-semibold leading-none tracking-[-0.04em] tabular-nums [font-style:var(--display-style)]",
          lead ? "text-[52px] text-display-accent sm:text-[64px]" : "text-[34px] text-foreground sm:text-[40px]",
        )}
      >
        {value}
      </p>
      <p className="text-[14px] font-semibold text-foreground">{label}</p>
      {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
    </div>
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
      <div className="flex flex-col gap-6">
        <PageHeader title="Bilan" />
        <EmptyState
          icon={BarChart3}
          title="Pas encore de candidature"
          description="Dès que tu ajoutes une candidature et lui donnes un statut, tes taux de réponse et tes délais apparaissent ici."
        />
      </div>
    );
  }

  const percentText = (value: number | null) => (value === null ? "·" : `${value} %`);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Bilan" meta={`Ce qui part, ce qui revient, et par quel canal, sur tes ${totals.all} candidatures suivies.`} />

      {/* The answer to "is it worth sending more?" leads: the response rate,
          then what it is made of. A band of figures, not four boxed tiles. */}
      <section aria-label="Chiffres clés" className="grid grid-cols-2 gap-x-6 gap-y-7 rounded-[28px] bg-hero-ground p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:gap-x-10">
        <div className="col-span-2 lg:col-span-1">
          <Figure lead label="Réponses" value={percentText(stats.responseRate)} hint={`${totals.responses} sur ${totals.sent} envoyées`} />
        </div>
        <Figure label="Envoyées" value={String(totals.sent)} />
        <Figure
          label="Délai de réponse"
          value={stats.averageResponseDays === null ? "·" : `${stats.averageResponseDays.toLocaleString("fr-FR")} j`}
          hint={
            stats.answeredWithinTwoWeeks
              ? `${stats.answeredWithinTwoWeeks.answered} sur ${stats.answeredWithinTwoWeeks.judged} sous 2 semaines`
              : "Pas encore de recul"
          }
        />
        <Figure label="Offres" value={String(totals.offers)} hint={`${totals.rejected} refus`} />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <SectionList title="Par canal" count={stats.bySource.length} icon={MessageSquare} description="Où tu trouves les offres, et ce que ça donne.">
        {stats.bySource.length === 0 ? (
          <EmptyState size="sm" icon={MessageSquare} title="Aucune candidature envoyée" description="Les canaux apparaissent dès la première candidature au statut « Envoyée »." />
        ) : (
          <ul className="divide-y divide-border">
            {stats.bySource.map((row) => (
              <li key={row.source} className="flex flex-col gap-2 px-3 py-3">
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="truncate font-semibold">{row.source}</span>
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
              <li key={row.company} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-[14px]">
                <span className="truncate font-semibold">{row.company}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {row.responses} réponse{row.responses > 1 ? "s" : ""} sur {row.sent}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionList>
      </div>
    </div>
  );
}
