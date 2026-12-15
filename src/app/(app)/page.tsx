import Link from "next/link";
import {
  ChevronRight,
  CircleAlert,
  Clock,
  ClipboardList,
  Flame,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { getHomeData, type TodayItem } from "@/lib/data/home";
import { getOnboardingState } from "@/lib/onboarding";
import { JourneyCard } from "@/components/onboarding/journey-card";
import { getProgress } from "@/lib/data/progress";
import { getSessionUser } from "@/lib/auth/session";
import { profileDisplayName } from "@/lib/data/profile";
import { badgeByKey } from "@/lib/progress/definitions";
import { GoalRing, LevelBar, StreakFlame } from "@/components/progress/progress-visuals";
import { QuickAddButton } from "@/components/home/quick-add-button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionList } from "@/components/ui/page";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/tooltip";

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
  const [data, progress, user] = await Promise.all([getHomeData(), getProgress(), getSessionUser()]);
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

  const goalDone = progress.weekly.done >= progress.weekly.goal;
  const remaining = progress.weekly.goal - progress.weekly.done;
  const earned = progress.badges.find((badge) => badge.earned);
  const nextBadge = progress.badges.find((badge) => !badge.earned);

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-muted-foreground">{todayLabel()}</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">
            {greeting()}, {firstName}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {goalDone
              ? "Objectif de la semaine atteint, belle régularité."
              : progress.weekly.done === 0
                ? "On commence la semaine ? Une candidature suffit."
                : `Encore ${remaining} candidature${remaining > 1 ? "s" : ""} cette semaine pour ton objectif.`}
          </p>
        </div>
        <StreakFlame days={progress.streak.current} doneToday={progress.streak.doneToday} />
      </header>

      {/* The habit first, like a language app: the ring is the week's goal,
          the bar the climb to the next level. */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="flex items-center gap-5 rounded-2xl border border-border bg-surface p-5">
          <GoalRing ratio={progress.weekly.ratio} label={`${progress.weekly.done}/${progress.weekly.goal}`} caption="cette semaine" />
          <div className="min-w-0 flex-1">
            <LevelBar
              levelName={progress.level.level.name}
              levelNumber={progress.level.level.level}
              ratio={progress.level.ratio}
              xp={progress.xp}
              nextXp={progress.level.next?.minXp ?? null}
            />
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {progress.streak.week.map((day) => (
                <Hint key={day.day} label={day.day}>
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-[10px] font-bold",
                    day.active
                      ? "bg-primary text-primary-foreground"
                      : day.isToday
                        ? "border border-dashed border-primary text-primary"
                        : "bg-surface-muted text-subtle-foreground",
                  )}
                >
                  {day.active ? "✓" : ""}
                </span>
                </Hint>
              ))}
              <span className="ml-1 text-[11px] text-muted-foreground">
                {progress.streak.doneToday ? "Série tenue aujourd'hui" : "Une action aujourd'hui garde la série"}
              </span>
            </div>
          </div>
        </section>

        <QuickAddButton />
      </div>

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
          <EmptyState size="sm" title="Rien d'urgent" description="Ajoute une offre ou relance une candidature pour faire avancer la série." />
        ) : (
          <ul className="divide-y divide-border">
            {data.today.map((item) => (
              <TodayRow key={item.id} item={item} />
            ))}
          </ul>
        )}
      </SectionList>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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

        <div className="flex flex-col gap-6">
          {/* One line of results: the detail (rates, channels, delays) lives
              in Bilan, not repeated here. */}
          <SectionList
            title="Tes chiffres"
            icon={Trophy}
            count={data.counts.active}
            description="candidatures actives"
            actions={
              <Link href="/stats" className={SECTION_LINK}>
                Bilan <ChevronRight className="size-3.5" />
              </Link>
            }
          >
            <p className="px-3 py-2.5 text-[13px] text-muted-foreground">
              <span className="font-bold tabular-nums text-foreground">{data.counts.sent}</span> envoyée{data.counts.sent > 1 ? "s" : ""}
              {" · "}
              <span className="font-bold tabular-nums text-foreground">{data.counts.interviews}</span> entretien{data.counts.interviews > 1 ? "s" : ""}
              {data.counts.offers > 0 && (
                <>
                  {" · "}
                  <span className="font-bold tabular-nums text-success">{data.counts.offers}</span> offre{data.counts.offers > 1 ? "s" : ""}
                </>
              )}
            </p>
          </SectionList>

          {(earned || nextBadge) && (
            <SectionList title="Récompenses" icon={Flame} count={progress.badges.filter((b) => b.earned).length} muted>
              <ul className="flex flex-col">
                {earned && (
                  <li className="flex items-start gap-2.5 px-1.5 py-1.5">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">★</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold">{earned.name}</span>
                      <span className="block text-[11px] text-muted-foreground">{badgeByKey(earned.key)?.description ?? earned.description}</span>
                    </span>
                  </li>
                )}
                {nextBadge && (
                  <li className="flex items-start gap-2.5 px-1.5 py-1.5">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-subtle-foreground">○</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-foreground">
                        {nextBadge.name} <span className="font-normal text-muted-foreground">· à débloquer</span>
                      </span>
                      <span className="block text-[11px] text-muted-foreground">{nextBadge.description}</span>
                    </span>
                  </li>
                )}
              </ul>
            </SectionList>
          )}
        </div>
      </div>
    </div>
  );
}
