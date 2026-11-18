import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { getHomeData } from "@/lib/data/home";
import { getProgress } from "@/lib/data/progress";
import { getSessionUser } from "@/lib/auth/session";
import { profileDisplayName } from "@/lib/data/profile";
import { GoalRing, StreakFlame, LevelBar } from "@/components/progress/progress-visuals";
import { Button } from "@/components/ui/button";
import { QuickAddButton } from "@/components/home/quick-add-button";

/**
 * Home.
 *
 * One screen, one question: what do I do today? The goal and the streak sit
 * at the top because they are the habit, the list in the middle is the work,
 * and the counts at the bottom are context, not decoration.
 */
export default async function HomePage() {
  const [data, progress, user] = await Promise.all([getHomeData(), getProgress(), getSessionUser()]);
  const firstName = profileDisplayName(user ?? {}).split(" ")[0];
  const goalDone = progress.weekly.done >= progress.weekly.goal;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-muted-foreground">Bonjour {firstName}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight">
            {goalDone
              ? "Objectif de la semaine atteint"
              : progress.weekly.done === 0
                ? "On commence la semaine ?"
                : `Encore ${progress.weekly.goal - progress.weekly.done} candidature${progress.weekly.goal - progress.weekly.done > 1 ? "s" : ""} cette semaine`}
          </h1>
        </div>
        <StreakFlame days={progress.streak.current} doneToday={progress.streak.doneToday} />
      </header>

      {/* The week's goal and the level, side by side: the habit and the climb. */}
      <section className="flex items-center gap-5 rounded-2xl border border-border bg-surface p-5">
        <GoalRing
          ratio={progress.weekly.ratio}
          label={`${progress.weekly.done}/${progress.weekly.goal}`}
          caption="cette semaine"
        />
        <div className="min-w-0 flex-1">
          <LevelBar
            levelName={progress.level.level.name}
            levelNumber={progress.level.level.level}
            ratio={progress.level.ratio}
            xp={progress.xp}
            nextXp={progress.level.next?.minXp ?? null}
          />
          <div className="mt-3 flex items-center gap-1.5">
            {progress.streak.week.map((day) => (
              <span
                key={day.day}
                title={day.day}
                className={
                  "flex size-6 items-center justify-center rounded-full text-[10px] font-semibold " +
                  (day.active
                    ? "bg-primary text-primary-foreground"
                    : day.isToday
                      ? "border border-dashed border-primary text-primary"
                      : "bg-surface-muted text-subtle-foreground")
                }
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

      {/* The one action that matters: paste an offer. */}
      <QuickAddButton />

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[15px] font-semibold">Aujourd&apos;hui</h2>
          {data.today.length > 0 && (
            <Link href="/opportunities" className="text-[13px] font-medium text-primary hover:underline">
              Tout voir
            </Link>
          )}
        </div>

        {data.today.length === 0 ? (
          <p className="rounded-2xl bg-surface-muted/60 px-4 py-6 text-center text-[13px] text-muted-foreground">
            Rien d&apos;urgent. Ajoutez une offre ou relancez une candidature.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.today.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-surface-hover"
                >
                  <span
                    className={
                      "size-2 shrink-0 rounded-full " +
                      (item.days < 0 ? "bg-danger" : item.kind === "deadline" ? "bg-warning" : "bg-primary")
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{item.company}</span>
                    <span className="block truncate text-[12px] text-muted-foreground">{item.title}</span>
                  </span>
                  <span className="shrink-0 text-[12px] font-medium text-muted-foreground">{item.label}</span>
                  <ArrowRight className="size-4 shrink-0 text-subtle-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.recent.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Reprendre</h2>
          <ul className="flex flex-col">
            {data.recent.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/opportunities/${item.applicationId}`}
                  className="flex items-center gap-3 border-b border-border py-2.5 last:border-0 hover:opacity-80"
                >
                  <span className="min-w-0 flex-1 truncate text-[14px]">
                    <span className="font-medium">{item.company}</span>
                    <span className="text-muted-foreground"> · {item.title}</span>
                  </span>
                  <span className="shrink-0 text-[12px] font-medium" style={{ color: item.statusColor }}>
                    {item.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid grid-cols-4 gap-2">
        {[
          { label: "Actives", value: data.counts.active },
          { label: "Envoyées", value: data.counts.sent },
          { label: "Entretiens", value: data.counts.interviews },
          { label: "Offres", value: data.counts.offers },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl bg-surface-muted/60 px-3 py-2.5 text-center">
            <p className="text-xl font-bold tabular-nums">{stat.value}</p>
            <p className="text-[11px] text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </section>

      {(!data.profileReady || !data.hasCv) && (
        <section className="flex flex-col gap-2 rounded-2xl border border-dashed border-border-strong p-4">
          <p className="text-[13px] font-medium">Pour que les scores et les documents soient justes</p>
          <div className="flex flex-wrap gap-2">
            {!data.profileReady && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/profile">Compléter mon profil</Link>
              </Button>
            )}
            {!data.hasCv && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/profile">Ajouter mon CV</Link>
              </Button>
            )}
          </div>
        </section>
      )}

      {data.totalApplications === 0 && (
        <p className="flex items-center justify-center gap-1.5 text-center text-[12px] text-subtle-foreground">
          <Plus className="size-3.5" /> Collez le lien d&apos;une offre pour commencer.
        </p>
      )}
    </div>
  );
}
