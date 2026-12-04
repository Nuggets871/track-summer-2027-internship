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
import { getProgress } from "@/lib/data/progress";
import { getSessionUser } from "@/lib/auth/session";
import { profileDisplayName } from "@/lib/data/profile";
import { badgeByKey } from "@/lib/progress/definitions";
import { GoalRing, LevelBar, StreakFlame } from "@/components/progress/progress-visuals";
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

/** The free lessons of a language app, transposed: what is still missing to
 * get a useful Match Score and documents, one step at a time. */
const PROFILE_LESSONS: { label: string; description: string; href: string; key: "profile" | "cv" | "letter" }[] = [
  { key: "profile", label: "Compléter ton profil", description: "Formation, compétences, expériences", href: "/profile#infos-personnelles" },
  { key: "cv", label: "Ajouter ton CV", description: "Le socle des lettres et du CV sur mesure", href: "/profile#cv" },
  { key: "letter", label: "Importer une lettre de référence", description: "Pour garder ta voix dans les lettres générées", href: "/profile#lettre-reference" },
];

/** The free lessons of a language app, transposed: what is still missing to
 * get a useful Match Score and documents, one step at a time. Each slot reads
 * as done / to do in words, not only by its colour. */
function ProfileLessons({ done }: { done: Record<string, boolean> }) {
  const remaining = PROFILE_LESSONS.filter((lesson) => !done[lesson.key]);
  if (remaining.length === 0) return null;

  const completed = PROFILE_LESSONS.length - remaining.length;
  const next = remaining[0];

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-primary-soft/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-primary-soft-foreground">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[14px] font-bold text-primary-soft-foreground">Pour bien démarrer</h2>
            <p className="text-[12px] text-muted-foreground">
            {completed}/{PROFILE_LESSONS.length} étapes · des scores et des documents justes
            </p>
          </div>
        </div>
        <Link
          href={next.href}
          className="btn-press flex shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-[13px] font-bold text-primary-foreground hover:bg-primary-hover"
        >
          {next.label} <ChevronRight className="size-3.5" />
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
        {PROFILE_LESSONS.map((lesson) => {
          const isDone = done[lesson.key];
          return (
            <li key={lesson.key}>
              <Link
                href={lesson.href}
                className={cn(
                  "flex h-full items-start gap-2 rounded-xl px-2.5 py-2 transition-colors",
                  isDone
                    ? "bg-surface/70 text-muted-foreground hover:bg-surface"
                    : "border border-primary/40 bg-surface text-foreground hover:border-primary",
                )}
              >
                <span
                  className={cn(
                    "mt-px flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                    isDone ? "bg-primary text-primary-foreground" : "border-2 border-primary/50",
                  )}
                  aria-hidden
                >
                  {isDone ? "✓" : ""}
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold">{lesson.label}</span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">{lesson.description}</span>
                  <span className="sr-only">{isDone ? "fait" : "à faire"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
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
                <span
                  key={day.day}
                  title={day.day}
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
              ))}
              <span className="ml-1 text-[11px] text-muted-foreground">
                {progress.streak.doneToday ? "Série tenue aujourd'hui" : "Une action aujourd'hui garde la série"}
              </span>
            </div>
          </div>
        </section>

        <QuickAddButton />
      </div>

      <ProfileLessons done={{ profile: data.profileReady, cv: data.hasCv, letter: data.hasCoverLetter }} />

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
          <SectionList title="Tes chiffres" icon={Trophy} count={data.counts.active} description="candidatures actives">
            <ul className="grid grid-cols-2 gap-px bg-border">
              {[
                { label: "Envoyées", value: data.counts.sent },
                { label: "Entretiens", value: data.counts.interviews },
                { label: "Offres", value: data.counts.offers },
                { label: "Série", value: progress.streak.current },
              ].map((stat) => (
                <li key={stat.label} className="bg-surface px-3 py-2.5">
                  <p className="text-lg font-extrabold tabular-nums leading-none">{stat.value}</p>
                  <p className="mt-1 text-[11px] font-medium text-muted-foreground">{stat.label}</p>
                </li>
              ))}
            </ul>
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

      {data.totalApplications === 0 && (
        <p className="text-center text-[12px] font-medium text-subtle-foreground">Colle le lien d&apos;une offre pour commencer.</p>
      )}
    </div>
  );
}
