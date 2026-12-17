import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getHomeData, type HomeData, type TodayItem } from "@/lib/data/home";
import { getOnboardingState } from "@/lib/onboarding";
import { JourneyCard } from "@/components/onboarding/journey-card";
import { getSessionUser } from "@/lib/auth/session";
import { profileDisplayName } from "@/lib/data/profile";
import { getCurrentTheme } from "@/lib/data/theme";
import { getAmbiance, isForestAmbiance, type Ambiance } from "@/lib/ambiance";
import { buildSceneModel, type SceneModel } from "@/lib/scenes/pipeline";
import { renderHomeScene, type SceneDetails, type SceneVariant } from "@/lib/scenes";
import { daysUntil } from "@/lib/utils";
import { PasteField } from "@/components/home/paste-field";
import { SceneLinks } from "@/components/home/scene-links";
import { LetterSketch } from "@/components/home/letter-sketch";
import { HeroUndergrowth, RecentUndergrowth } from "@/components/home/forest-undergrowth";
import { cn } from "@/lib/utils";

export const metadata = { title: "Accueil" };

function todayLabel() {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 6) return "Bonne nuit";
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/**
 * The hero answers one question: what is the next thing I owe? The number
 * of days is the headline, the rest says to whom.
 */
function heroText(item: TodayItem | undefined): { headline: string; line: string } {
  if (!item) return { headline: "Rien d'urgent", line: "Ajoute une offre ou relance une candidature." };
  const late = -item.days;
  if (item.kind === "deadline") {
    if (item.days > 0) return { headline: plural(item.days, "jour"), line: `avant la deadline de ${item.company}` };
    if (item.days === 0) return { headline: "Aujourd'hui", line: `la deadline de ${item.company}` };
    return { headline: plural(late, "jour"), line: `de retard sur la deadline de ${item.company}` };
  }
  if (item.days === 0) return { headline: "Aujourd'hui", line: `${item.label} · ${item.company}` };
  return { headline: plural(late, "jour"), line: `de retard : ${item.label} · ${item.company}` };
}

/** The status pill of a row, from the meaning of the status, not its hue. */
const STATUS_PILL: Record<string, string> = {
  SAVED: "bg-surface-muted text-muted-foreground",
  PREPARING: "bg-primary-soft text-primary-soft-foreground",
  APPLIED: "bg-info-soft text-info-foreground",
  INTERVIEW: "bg-nav-active text-nav-active-foreground",
  OFFER: "bg-success-soft text-success-foreground",
  REJECTED: "bg-danger-soft text-danger-foreground",
};

/** What each figure of a forest scene says when pointed at: who, where it
 * stands, and the deadline when one is ahead. */
function sceneDetails(pipeline: HomeData["pipeline"]): SceneDetails {
  const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
  return Object.fromEntries(
    pipeline.map((application) => {
      const days = application.deadline ? daysUntil(application.deadline) : null;
      const note = days === null || days < 0 ? "" : days === 0 ? "échéance aujourd'hui" : `échéance ${shortDate.format(application.deadline!)}`;
      return [application.id, { company: application.company, status: application.status, note }];
    }),
  );
}

/** The narrow scene: its least height, where it scrolls sideways (on a phone),
 * and its greatest, once it fills a wider hero. */
const NARROW_HEIGHT = 300;
const NARROW_MAX_HEIGHT = 380;

function SceneLayer({ variants, view }: { variants: SceneVariant[]; view: "wide" | "narrow" }) {
  return variants.map((variant) => (
    <div
      key={`${variant.key}-${view}`}
      className={cn(
        view === "wide" ? "absolute inset-0" : "w-[max(100cqw,var(--narrow-width))] shrink-0 md:w-[max(100cqw,calc(var(--narrow-width)*0.8))]",
        variant.mode === "light" && "dark:hidden",
        variant.mode === "dark" && "hidden dark:block",
      )}
      // The narrow scene fills the width of the hero, keeping its proportions
      // up to a ceiling past which more of its canvas shows on the left. Too
      // narrow a hero would shrink it: it keeps its phone size (a little less
      // from a tablet on) and scrolls.
      style={
        view === "narrow"
          ? ({ "--narrow-width": `${variant.narrowWidth}px`, aspectRatio: `${variant.narrowWidth} / ${NARROW_HEIGHT}`, maxHeight: NARROW_MAX_HEIGHT } as React.CSSProperties)
          : undefined
      }
      dangerouslySetInnerHTML={{ __html: view === "wide" ? variant.wide : variant.narrow }}
    />
  ));
}

function Hero({ data, ambiance, palette, model }: { data: HomeData; ambiance: Ambiance; palette: string; model: SceneModel }) {
  const next = data.today[0];
  const { headline, line } = heroText(next);
  const centered = ambiance.id === "cercle";
  const variants = renderHomeScene(ambiance.id, model, { palette, details: ambiance.liveScene ? sceneDetails(data.pipeline) : {}, narrowHeight: NARROW_HEIGHT });
  const others = data.today.slice(1, 3);
  // A living scene answers the pointer: the text above it lets the pointer
  // through, except on its own links.
  const live = ambiance.liveScene;
  const Layer = live ? SceneLinks : "div";

  return (
    <section
      aria-label="Prochaine échéance"
      className={cn(
        "relative overflow-hidden rounded-[28px] bg-hero-ground",
        // A scene sits behind the text only from a wide laptop on: narrower,
        // its figures would run under the words, so it comes under them.
        centered ? "xl:h-[460px]" : ambiance.liveScene ? "xl:h-[430px]" : "xl:h-[440px]",
      )}
    >
      <Layer className="hidden xl:block">
        <SceneLayer variants={variants} view="wide" />
      </Layer>
      <div
        className={cn(
          "relative flex flex-col px-6 pb-6 pt-7 md:px-11 xl:pt-8",
          // The log and the branch start closer to the words than the planter:
          // their text column is narrower.
          centered ? "mx-auto max-w-[680px] items-center text-center" : ambiance.liveScene ? "xl:max-w-[400px]" : "xl:max-w-[480px]",
          live && "xl:pointer-events-none [&_a]:pointer-events-auto",
        )}
      >
        <h1
          className={cn(
            "font-display font-semibold tracking-[-0.045em] [font-style:var(--display-style)] md:whitespace-nowrap",
            headline.length > 8 ? "text-[clamp(48px,5vw,80px)]/[0.9]" : "text-[clamp(64px,7.5vw,104px)]/[0.9]",
          )}
        >
          {headline}
        </h1>
        <p className="mt-6 text-[20px] font-medium leading-snug tracking-[-0.01em] xl:mt-4 xl:text-[18px]">{line}</p>
        {next && <p className="mt-1.5 text-[14px] text-muted-foreground">{next.title}</p>}
        <div className={cn("mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 xl:mt-5", centered && "justify-center")}>
          {next && (
            <Link
              href={next.href}
              className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Ouvrir la candidature
            </Link>
          )}
          <Link href="/opportunities" className="inline-flex items-center gap-0.5 text-[14px] font-medium hover:underline">
            Tout voir <ChevronRight className="size-4" />
          </Link>
        </div>
        {others.length > 0 && (
          <ul className={cn("mt-5 flex flex-col gap-1 text-[13px] text-muted-foreground xl:mt-3.5 xl:gap-0.5 xl:text-[12px]", centered && "items-center")}>
            {others.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="hover:text-foreground hover:underline">
                  Ensuite : <span className="font-semibold text-foreground">{item.company}</span> · <span className="whitespace-nowrap">{item.label.toLowerCase()}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Below a wide laptop width the scene comes under the text. Where it does
          not fit, it scrolls sideways, starting from its right, where the figures are.
          On a phone a forest leaves it out: the forest grows around the card
          instead (forest-undergrowth.tsx). */}
      <div dir="rtl" className={cn("@container overflow-x-auto [scrollbar-width:thin] xl:hidden", isForestAmbiance(ambiance.id) && "max-md:hidden")}>
        <Layer dir="ltr" className="flex w-max">
          <SceneLayer variants={variants} view="narrow" />
        </Layer>
      </div>
    </section>
  );
}

function Recent({ items, ambiance }: { items: HomeData["recent"]; ambiance: Ambiance }) {
  return (
    <section aria-labelledby="titre-reprendre" className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between">
        <h2 id="titre-reprendre" className="text-[17px] font-semibold tracking-[-0.015em]">
          Reprendre
        </h2>
        <Link href="/opportunities" className="inline-flex items-center gap-0.5 text-[13px] text-muted-foreground hover:text-foreground">
          Toutes les candidatures <ChevronRight className="size-3.5" />
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="border-t border-border py-3 text-[14px] text-muted-foreground">Colle le lien d&apos;une offre pour commencer.</p>
      ) : (
        <div className="relative">
          {isForestAmbiance(ambiance.id) && <RecentUndergrowth ambiance={ambiance.id} />}
          <ul>
            {items.map((item) => {
              const faded = item.statusKey === "REJECTED" || item.statusKey === "ARCHIVED";
              return (
                <li key={item.id}>
                  <Link
                    href={`/opportunities/${item.applicationId}`}
                    className={cn("group grid min-h-11 grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-x-3.5 border-t border-border py-2 text-[14px] sm:grid-cols-[200px_minmax(0,1fr)_auto_auto_16px]")}
                  >
                    <span className={cn("truncate", faded ? "text-muted-foreground" : "font-semibold")}>{item.company}</span>
                    <span className="hidden truncate text-muted-foreground sm:block">{item.title}</span>
                    <span className="hidden text-[12px] tabular-nums text-muted-foreground sm:block">
                      {item.matchScore !== null ? `Match ${item.matchScore} %` : ""}
                    </span>
                    <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-medium", STATUS_PILL[item.statusKey] ?? STATUS_PILL.SAVED)}>
                      {item.status}
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export default async function HomePage() {
  const [data, user, look] = await Promise.all([getHomeData(), getSessionUser(), getCurrentTheme()]);
  const firstName = profileDisplayName(user ?? {}).split(" ")[0];
  const journey = user ? await getOnboardingState(user.id) : null;
  const ambiance = getAmbiance(look.ambiance);

  const greetingRow = (
    <p
      className={cn(
        "mb-3 flex flex-wrap items-center gap-2.5 text-[17px] font-medium tracking-[-0.01em]",
        ambiance.id === "cercle" && "justify-center",
        // on a phone, room for the moss and mushrooms on the card's top edge
        isForestAmbiance(ambiance.id) && "max-md:mb-9",
      )}
    >
      {greeting()}
      {firstName ? `, ${firstName}` : ""}
      <span className="inline-flex h-6 items-center rounded-full bg-primary-soft px-2.5 text-[12px] font-medium text-primary-soft-foreground">{todayLabel()}</span>
    </p>
  );

  // A folder still being filled: the greeting and that folder, nothing at zero.
  if (journey?.pending) {
    return (
      <div className="flex w-full flex-col">
        {greetingRow}
        <JourneyCard state={journey} label={firstName ? `Dossier de ${firstName}` : "Ton dossier"} />
      </div>
    );
  }

  const model = buildSceneModel({
    applications: data.pipeline,
    sentTotal: data.counts.sent,
    focusApplicationId: data.today[0]?.applicationId ?? null,
  });

  return (
    <div className="flex w-full flex-col">
      {greetingRow}
      <div className="relative">
        <Hero data={data} ambiance={ambiance} palette={look.palette} model={model} />
        {isForestAmbiance(ambiance.id) && <HeroUndergrowth ambiance={ambiance.id} />}
      </div>
      <div className={cn("mt-4", ambiance.id === "cercle" ? "xl:mx-auto xl:-mt-9 xl:w-full xl:max-w-[880px]" : "xl:mx-10 xl:-mt-9")}>
        <PasteField prominent={data.today.length === 0} />
      </div>
      <div className={cn("mt-8 grid gap-10 px-1.5", !data.hasCoverLetter && "lg:grid-cols-[minmax(0,1fr)_260px]")}>
        <Recent items={data.recent} ambiance={ambiance} />
        {!data.hasCoverLetter && <LetterSketch />}
      </div>
    </div>
  );
}
