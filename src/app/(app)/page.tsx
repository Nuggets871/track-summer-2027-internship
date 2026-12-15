import Link from "next/link";
import {
  ChevronRight,
  CircleAlert,
  Clock,
  ClipboardList,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { getHomeData, type TodayItem } from "@/lib/data/home";
import { getOnboardingState } from "@/lib/onboarding";
import { JourneyCard } from "@/components/onboarding/journey-card";
import { getSessionUser } from "@/lib/auth/session";
import { profileDisplayName } from "@/lib/data/profile";
import { QuickAddButton } from "@/components/home/quick-add-button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionList } from "@/components/ui/page";
import { cn } from "@/lib/utils";

export const metadata = { title: "Accueil" };

const SECTION_LINK =
  "flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-1 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground";

function todayLabel() {
  const label = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 6) return "Bonne nuit";
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

/** After the first application: the one profile suggestion still worth a
 * line, a past letter that keeps the student's own voice in the new ones. */
function ReferenceLetterHint() {
  return (
    <Link
      href="/profile#lettre-reference"
      className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary-soft/70 px-4 py-3 text-[13.5px] font-semibold text-primary-soft-foreground transition-colors hover:border-primary"
    >
      <Sparkles className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">Importe une de tes lettres : Plume gardera ta voix.</span>
      <ChevronRight className="size-4 shrink-0" />
    </Link>
  );
}

function TodayRow({ item }: { item: TodayItem }) {
  const Icon: LucideIcon = item.kind === "deadline" ? CircleAlert : Clock;
  const late = item.days < 0;
  return (
    <li>
      <Link href={item.href} className="group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-surface-hover">
        <Icon className={cn("size-4 shrink-0", late ? "text-danger" : item.kind === "deadline" ? "text-warning" : "text-primary")} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{item.company}</span>
          <span className="block truncate text-[12px] text-muted-foreground">{item.title}</span>
        </span>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
            late ? "bg-danger-soft text-danger-foreground" : item.kind === "deadline" ? "bg-warning-soft text-warning-foreground" : "bg-primary-soft text-primary-soft-foreground",
          )}
        >
          {item.label}
        </span>
        <ChevronRight className="size-4 shrink-0 text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      </Link>
    </li>
  );
}

export default async function HomePage() {
  const [data, user] = await Promise.all([getHomeData(), getSessionUser()]);
  const firstName = profileDisplayName(user ?? {}).split(" ")[0];
  const journey = user ? await getOnboardingState(user.id) : null;

  // A folder still being filled: the greeting and that folder, nothing at zero.
  if (journey?.pending) {
    return (
      <div className="flex w-full flex-col gap-6">
        <header>
          <p className="text-[12px] font-semibold text-muted-foreground">{todayLabel()}</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">
            {greeting()}, {firstName}
          </h1>
        </header>
        <JourneyCard state={journey} label={firstName ? `Dossier de ${firstName}` : "Ton dossier"} />
      </div>
    );
  }

  const { sent, interviews, offers } = data.counts;

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-muted-foreground">{todayLabel()}</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">
            {greeting()}, {firstName}
          </h1>
        </div>
        {/* The results in one line; the detail (rates, channels, delays) is
            in Bilan. */}
        {sent > 0 && (
          <Link href="/stats" className="group flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground">
            <span className="font-bold tabular-nums text-foreground">{sent}</span> envoyée{sent > 1 ? "s" : ""}
            <span aria-hidden>·</span>
            <span className="font-bold tabular-nums text-foreground">{interviews}</span> entretien{interviews > 1 ? "s" : ""}
            {offers > 0 && (
              <>
                <span aria-hidden>·</span>
                <span className="font-bold tabular-nums text-success">{offers}</span> offre{offers > 1 ? "s" : ""}
              </>
            )}
            <ChevronRight className="size-3.5" />
          </Link>
        )}
      </header>

      <QuickAddButton />

      {!data.hasCoverLetter && <ReferenceLetterHint />}

      <SectionList
        title="Aujourd'hui"
        icon={Clock}
        count={data.today.length}
        description={data.today.length === 0 ? undefined : "Ce qui n'attend plus que toi."}
        actions={
          data.today.length > 0 ? (
            <Link href="/opportunities" className={SECTION_LINK}>
              Tout voir <ChevronRight className="size-3.5" />
            </Link>
          ) : undefined
        }
      >
        {data.today.length === 0 ? (
          <EmptyState size="sm" title="Rien d'urgent" description="Ajoute une offre ou relance une candidature." />
        ) : (
          <ul className="divide-y divide-border">
            {data.today.map((item) => (
              <TodayRow key={item.id} item={item} />
            ))}
          </ul>
        )}
      </SectionList>

      <SectionList
        title="Reprendre"
        icon={ClipboardList}
        count={data.recent.length}
        description="Tes candidatures les plus récentes."
        actions={
          <Link href="/opportunities" className={SECTION_LINK}>
            Tout voir <ChevronRight className="size-3.5" />
          </Link>
        }
      >
        {data.recent.length === 0 ? (
          <EmptyState size="sm" title="Aucune candidature" description="Colle le lien d'une offre pour commencer." />
        ) : (
          <ul className="divide-y divide-border">
            {data.recent.map((item) => (
              <li key={item.id}>
                <Link href={`/opportunities/${item.applicationId}`} className="group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-surface-hover">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">
                      {item.company} <span className="font-normal text-muted-foreground">· {item.title}</span>
                    </span>
                    <span className="flex items-center gap-2 text-[12px]">
                      <span className="font-semibold" style={{ color: item.statusColor }}>
                        {item.status}
                      </span>
                      {item.matchScore !== null && (
                        <span className="text-muted-foreground">Match {item.matchScore}%</span>
                      )}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionList>
    </div>
  );
}
