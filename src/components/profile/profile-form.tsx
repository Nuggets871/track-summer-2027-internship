"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { BadgeCheck, CircleCheck, Plus, Trash2, WandSparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Hint } from "@/components/ui/tooltip";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";
import { COMMON_LANGUAGES, LANGUAGE_LEVELS } from "@/lib/constants";
import { saveProfileDraft } from "@/lib/actions/profile";
import type { ProfileDraft } from "@/lib/profile-draft";
import type { LanguageCertification, ProfileLanguage } from "@/lib/job-matching";
import { certificationKind, certificationsFor } from "@/lib/language-certifications";
import { AutoTextarea } from "@/components/profile/auto-textarea";
import { ChipsInput } from "@/components/profile/chips-input";
import { CvEntryButton } from "@/components/profile/cv-entry-button";
import { InfoDot, PathTimeline } from "@/components/profile/path-timeline";
import {
  experienceYears,
  highestEducationFields,
  keptEducations,
  keptExperiences,
  keptProjects,
  markDeclaredHighest,
  monthsToWeeks,
  PROFILE_SECTIONS,
  sectionProgress,
  toEducationEntry,
  toExperienceEntry,
  toProjectEntry,
  weeksToMonths,
  type PathEntry,
  type ProfileSection,
} from "@/lib/profile-form";

/**
 * The profile, as a form someone can actually finish.
 *
 * Four parts, one per tab, named after what the job boards call them (profile,
 * path, skills, search) rather than after the database columns. A rail on the
 * left says how far each part is and which one to open first; it never blocks
 * saving, because half a profile is still worth more than none.
 *
 * Switching parts does not move the page: the rail and the part panel share a
 * viewport-sized frame, and only the panel scrolls. Opening a part is therefore
 * the same gesture whether it is the first or the last, and the title of the
 * part stays on screen while its fields scroll under it.
 *
 * The same form opens empty from the profile page and pre-filled after a CV
 * import: the CV fills fields, it never replaces the screen. Whatever the
 * person typed is kept in this component while they move between tabs, and
 * every save sends the whole draft, so a tab is never saved half a form.
 */
export function ProfileForm({
  initial,
  initialSection = "profil",
  email,
  fromCv = false,
  hasCv = false,
  parsedAt = null,
}: {
  initial: ProfileDraft;
  /** The tab to open, e.g. the one the CV import left something to check. */
  initialSection?: ProfileSection;
  /** The sign-in address, shown but never edited here. */
  email: string;
  /** True right after an import: the panel says where it comes from. */
  fromCv?: boolean;
  hasCv?: boolean;
  parsedAt?: Date | null;
}) {
  const [draft, setDraft] = useState(initial);
  // What was last saved, as text: comparing it to the draft is what says
  // "modifications non enregistrées" without a second source of truth.
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [section, setSection] = useState<ProfileSection>(initialSection);
  const [showCvBanner, setShowCvBanner] = useState(fromCv);
  const [pending, startTransition] = useTransition();
  // Bumped by "Annuler": the parts keep their own copy of the lists being
  // typed, so they remount from the restored draft.
  const [resets, setResets] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);

  const dirty = JSON.stringify(draft) !== saved;
  const progress = sectionProgress(draft);
  const totalDone = PROFILE_SECTIONS.reduce((sum, { key }) => sum + progress[key].done, 0);
  const totalFields = PROFILE_SECTIONS.reduce((sum, { key }) => sum + progress[key].total, 0);
  const current = PROFILE_SECTIONS.find(({ key }) => key === section) ?? PROFILE_SECTIONS[0];

  const save = () => {
    startTransition(async () => {
      try {
        await saveProfileDraft(draft);
        setSaved(JSON.stringify(draft));
        setShowCvBanner(false);
        toast.success("Profil enregistré");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Enregistrement impossible");
      }
    });
  };

  // Ctrl+S / Cmd+S saves, the reflex after typing. Nothing else on this page
  // uses the browser's save dialog, so taking the key costs nothing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (dirty && !pending) save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  // A part opens at its own top: keeping the previous scroll position would
  // drop the person halfway down a part they just opened.
  const openSection = (key: ProfileSection) => {
    setSection(key);
    bodyRef.current?.scrollTo({ top: 0 });
  };

  return (
    <div className="flex h-full min-h-[560px] flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 md:flex-row md:gap-7">
        {/* The plan of the page, and how far each part is. Below the panel on
            a phone, so the part being edited is the first thing on screen. On
            a narrow screen the rail lies flat, one row of tabs, so it never
            pushes the panel below the fold. */}
        <aside className="order-2 flex shrink-0 flex-col gap-1 rounded-2xl border border-border bg-surface p-2 md:order-1 md:w-60 md:gap-2 md:p-2.5">
          <div className="hidden items-center justify-between gap-2 px-2 pt-1 pb-0.5 md:flex">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle-foreground">Ta progression</p>
            <p className="text-[11.5px] font-medium tabular-nums text-muted-foreground">
              {totalDone}/{totalFields}
            </p>
          </div>
          <div className="mx-1 mb-0.5 hidden h-1.5 overflow-hidden rounded-full bg-surface-muted md:block" aria-hidden>
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${Math.round((totalDone / totalFields) * 100)}%` }}
            />
          </div>

          <div className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible" role="tablist" aria-label="Parties du profil">
            {PROFILE_SECTIONS.map(({ key, label }, index) => {
              const { done, total } = progress[key];
              const complete = done === total;
              const active = section === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => openSection(key)}
                  className={cn(
                    "group flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors md:gap-3",
                    active ? "bg-primary-soft" : "hover:bg-surface-hover",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-colors",
                      complete
                        ? "bg-success-soft text-success-foreground"
                        : active
                          ? "bg-primary text-primary-foreground"
                          : "bg-surface-muted text-subtle-foreground",
                    )}
                  >
                    {complete ? <CircleCheck className="size-3.5" /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          "block whitespace-nowrap text-[13px]",
                          active ? "font-semibold text-primary-soft-foreground" : "font-medium text-foreground",
                        )}
                      >
                        {label}
                      </span>
                      <span className="hidden text-[11px] tabular-nums text-subtle-foreground md:inline">
                        {done}/{total}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="order-1 flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border border-border bg-surface md:overflow-hidden">
          {/* The part's title sits on the border of the panel, so it is always
              visible, whatever the length of the part below. */}
          <header className="relative px-5 pt-5 pb-4 sm:px-7">
            <h2 className="text-[22px] font-semibold tracking-tight text-foreground sm:text-[24px]">{current.label}</h2>
            <span className="pointer-events-none absolute -top-px left-5 h-[3px] w-12 rounded-b-full bg-primary sm:left-7" aria-hidden />
          </header>

          <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto border-t border-border pb-8">
            <div key={`${section}-${resets}`} className="animate-fade-in px-5 pt-5 sm:px-7">
              {showCvBanner && <CvFilledBanner onDismiss={() => setShowCvBanner(false)} />}
              {section === "profil" && <IdentityCard draft={draft} email={email} set={set} />}
              {section === "parcours" && <PathCard draft={draft} set={set} />}
              {section === "competences" && <SkillsCard draft={draft} set={set} />}
              {section === "recherche" && <SearchCard draft={draft} set={set} />}
            </div>
          </div>

          {/* The save stays attached to the panel: with tabs, a button at the
              end of one tab reads as "this tab only". */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <SaveState dirty={dirty} />
              <CvAction hasCv={hasCv} parsedAt={parsedAt} disabled={dirty} />
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraft(JSON.parse(saved) as ProfileDraft);
                  setResets((count) => count + 1);
                }}
                disabled={!dirty || pending}
              >
                Annuler
              </Button>
              <Button size="sm" onClick={() => save()} disabled={!dirty || pending}>
                <kbd className="hidden font-sans text-[11px] font-normal opacity-70 sm:inline">Ctrl S</kbd>
                {pending ? "Enregistrement..." : "Enregistrer"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

type Setter = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => void;

/** Said only when there is something to save: the disabled buttons already
 * say the rest. */
function SaveState({ dirty }: { dirty: boolean }) {
  if (!dirty) return null;
  return <p className="animate-fade-in text-[12px] font-medium text-warning-foreground">Modifications non enregistrées</p>;
}

/** The CV import, as one quiet button in the form's bar rather than a banner
 * above it: it is the fastest way to fill the profile, not a step of the form.
 * The file picker and the read summary are the ones of the first-run screen.
 *
 * Importing while the form holds unsaved edits would lose them (the import
 * reloads the form from the server), so it is disabled and the bar says why:
 * one button, no dialog asking which to keep.
 */
function CvAction({ hasCv, parsedAt, disabled }: { hasCv: boolean; parsedAt: Date | null; disabled: boolean }) {
  if (disabled) {
    // A focusable span rather than a disabled button, so the tooltip that
    // says why still opens.
    return (
      <Hint label="Enregistre tes modifications avant d'importer un CV : l'import recharge le formulaire.">
        <span
          tabIndex={0}
          aria-disabled="true"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-subtle-foreground"
        >
          <WandSparkles className="size-3.5" aria-hidden />
          CV
        </span>
      </Hint>
    );
  }
  return (
    <CvEntryButton
      hasCv={hasCv}
      parsedAt={parsedAt}
      destination="inPlace"
      variant="plain"
    />
  );
}

function CvFilledBanner({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-primary-soft/45 px-3.5 py-2.5">
      <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-foreground">
        Rempli à partir de ton CV. Relis ce qui compte, puis complète ce qu&apos;il ne disait pas.
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded-md px-2 py-1 text-[12px] font-medium text-primary-soft-foreground hover:underline"
      >
        Compris
      </button>
    </div>
  );
}

/** A block of the form: a title, an optional action, its fields.
 *
 * suppressHydrationWarning: password managers such as Proton Pass add a
 * `data-protonpass-form` attribute to form containers before React hydrates,
 * the same kind of extension noise as the <body> attributes handled in the app
 * layout. Without it, every dev reload of the profile page logs a hydration
 * error for an attribute the app never rendered. */
function Block({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section suppressHydrationWarning className="flex flex-col gap-4">
      <header className="flex min-h-8 items-center justify-between gap-3 border-b border-border pb-2.5">
        <h3 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

function Field({ label, info, children, className }: { label: string; info?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span className="flex items-center gap-1 text-[12px] font-medium text-foreground">
        {label}
        {info && <InfoDot text={info} />}
      </span>
      {children}
    </div>
  );
}

function IdentityCard({ draft, email, set }: { draft: ProfileDraft; email: string; set: Setter }) {
  return (
    <div className="flex flex-col gap-7">
      <Block title="Qui tu es">
        <Field label="Titre">
          <Input
            className="h-11 text-[15px] font-medium"
            value={draft.headline}
            onChange={(e) => set("headline", e.target.value)}
            placeholder="Étudiante en école de commerce · marketing digital"
            aria-label="Titre"
          />
        </Field>
        <Field label="Présentation">
          <AutoTextarea
            value={draft.summary}
            onChange={(e) => set("summary", e.target.value)}
            placeholder="Je cherche un stage de six mois en…"
            aria-label="Présentation"
          />
        </Field>
      </Block>

      <Block title="Comment te joindre">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Prénom">
            <Input value={draft.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="given-name" aria-label="Prénom" />
          </Field>
          <Field label="Nom">
            <Input value={draft.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="family-name" aria-label="Nom" />
          </Field>
          <Field label="Email" info="C'est ton adresse de connexion : elle se change dans les paramètres du compte.">
            <Input value={email} readOnly disabled className="opacity-70" aria-label="Email" />
          </Field>
          <Field label="Téléphone">
            <Input
              type="tel"
              value={draft.phone}
              onChange={(e) => set("phone", e.target.value)}
              autoComplete="tel"
              placeholder="06 12 34 56 78"
              aria-label="Téléphone"
            />
          </Field>
          <Field label="Ville" className="sm:col-span-2">
            <Input
              value={draft.location}
              onChange={(e) => set("location", e.target.value)}
              autoComplete="address-level2"
              placeholder="Lyon, France"
              aria-label="Ville"
            />
          </Field>
        </div>
      </Block>

      <Block title="Tes liens">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="LinkedIn">
            <Input type="url" value={draft.linkedinUrl} onChange={(e) => set("linkedinUrl", e.target.value)} placeholder="linkedin.com/in/…" inputMode="url" aria-label="LinkedIn" />
          </Field>
          <Field label="GitHub">
            <Input type="url" value={draft.githubUrl} onChange={(e) => set("githubUrl", e.target.value)} placeholder="github.com/…" inputMode="url" aria-label="GitHub" />
          </Field>
          <Field label="Portfolio">
            <Input type="url" value={draft.portfolioUrl} onChange={(e) => set("portfolioUrl", e.target.value)} placeholder="ton-site.fr" inputMode="url" aria-label="Portfolio" />
          </Field>
        </div>
      </Block>
    </div>
  );
}

/**
 * The path: jobs, studies and personal experiences as three timelines. Each
 * list keeps its entries as typed (an entry being written stays on screen) and
 * writes the cleaned list back into the draft at every change, so "non
 * enregistré" and the sidebar count stay honest.
 *
 * The summary fields the matching reads are not asked for here: the level,
 * name and year of the highest degree come from the study marked as such, and
 * the years of experience are counted from the dated jobs.
 */
function PathCard({ draft, set }: { draft: ProfileDraft; set: Setter }) {
  const [experiences, setExperiences] = useState<PathEntry[]>(() => draft.experiences.map(toExperienceEntry));
  const [educations, setEducations] = useState<PathEntry[]>(() =>
    markDeclaredHighest(draft.educationHistory.map(toEducationEntry), draft.educationLevel),
  );
  const [projects, setProjects] = useState<PathEntry[]>(() => draft.projects.map(toProjectEntry));

  return (
    <div className="flex flex-col gap-10">
      <PathTimeline
        kind="experience"
        entries={experiences}
        onChange={(entries) => {
          setExperiences(entries);
          set("experiences", keptExperiences(entries));
          const years = experienceYears(entries);
          if (years !== null) set("yearsOfExperience", years);
        }}
      />

      <PathTimeline
        kind="education"
        entries={educations}
        onChange={(entries) => {
          const hadHighest = educations.some((entry) => entry.highest);
          setEducations(entries);
          set("educationHistory", keptEducations(entries));
          const highest = highestEducationFields(entries);
          if (highest) {
            set("educationLevel", highest.educationLevel);
            set("fieldOfStudy", highest.fieldOfStudy);
            set("graduationYear", highest.graduationYear);
          } else if (hadHighest) {
            // Unmarked or deleted: the profile no longer claims a degree.
            set("educationLevel", "");
            set("fieldOfStudy", "");
            set("graduationYear", null);
          }
        }}
      />

      <PathTimeline
        kind="personal"
        entries={projects}
        onChange={(entries) => {
          setProjects(entries);
          set("projects", keptProjects(entries));
        }}
      />
    </div>
  );
}

const emptyLanguage = (): ProfileLanguage => ({ language: "", level: "INTERMEDIATE", detail: "", certifications: [] });

function SkillsCard({ draft, set }: { draft: ProfileDraft; set: Setter }) {
  const { confirm, confirmDialog } = useConfirm();
  const setLanguage = (index: number, next: ProfileLanguage) =>
    set(
      "languages",
      draft.languages.map((item, i) => (i === index ? next : item)),
    );

  const removeLanguage = async (index: number) => {
    const language = draft.languages[index];
    if (language.language.trim()) {
      const accepted = await confirm({
        title: "Supprimer cette langue ?",
        message: `${language.language} et ses certifications disparaîtront de ton profil.`,
        confirmLabel: "Supprimer",
      });
      if (!accepted) return;
    }
    set(
      "languages",
      draft.languages.filter((_, i) => i !== index),
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <Block title="Compétences">
        <ChipsInput
          values={draft.skills}
          onChange={(skills) => set("skills", skills)}
          placeholder="Tape une compétence puis Entrée"
          aria-label="Ajouter une compétence"
        />
      </Block>

      <Block
        title="Langues"
        action={draft.languages.length > 0 && <AddButton label="Ajouter" onClick={() => set("languages", [...draft.languages, emptyLanguage()])} />}
      >
        {draft.languages.length === 0 ? (
          <EmptyLine action="Ajouter une langue" onClick={() => set("languages", [emptyLanguage()])}>
            Aucune langue encore.
          </EmptyLine>
        ) : (
          <div className="flex flex-col gap-3">
            {draft.languages.map((language, index) => (
              <LanguageRow
                key={index}
                language={language}
                onChange={(next) => setLanguage(index, next)}
                onRemove={() => removeLanguage(index)}
              />
            ))}
          </div>
        )}
      </Block>
      <datalist id="profile-common-languages">
        {COMMON_LANGUAGES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {confirmDialog}
    </div>
  );
}

/** A language, its level, and the certificates that prove it (TOEIC 945/990).
 * The certificates of that language come first in the list. */
function LanguageRow({
  language,
  onChange,
  onRemove,
}: {
  language: ProfileLanguage;
  onChange: (language: ProfileLanguage) => void;
  onRemove: () => void;
}) {
  const certifications = language.certifications ?? [];
  const { suggested, others } = certificationsFor(language.language);
  const setCertification = (index: number, next: LanguageCertification) =>
    onChange({ ...language, certifications: certifications.map((item, i) => (i === index ? next : item)) });

  return (
    <div className="rounded-2xl border border-border p-3">
      <div className="grid grid-cols-[minmax(0,1fr)_9rem_auto] items-center gap-2">
        <Input
          value={language.language}
          onChange={(e) => onChange({ ...language, language: e.target.value })}
          placeholder="Anglais"
          aria-label="Langue"
          list="profile-common-languages"
          className="font-medium"
        />
        <Select value={language.level} onValueChange={(level) => onChange({ ...language, level })}>
          <SelectTrigger aria-label="Niveau">
            <SelectValue>{LANGUAGE_LEVELS.find((level) => level.value === language.level)?.label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {LANGUAGE_LEVELS.map((level) => (
              <SelectItem key={level.value} value={level.value}>
                {level.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <RemoveButton onClick={onRemove} label="Supprimer cette langue" />
      </div>

      {certifications.length > 0 && (
        <ul className="mt-2.5 flex flex-col gap-2 border-t border-border pt-2.5">
          {certifications.map((certification, index) => {
            const kind = certificationKind(certification.name);
            const custom = !kind && certification.name !== "";
            return (
              <li key={index} className="grid grid-cols-[minmax(0,1fr)_8.5rem_auto] items-center gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <BadgeCheck className="size-4 shrink-0 text-primary" aria-hidden />
                  {custom ? (
                    <Input
                      autoFocus
                      value={certification.name === OTHER_CERTIFICATION ? "" : certification.name}
                      onChange={(e) => setCertification(index, { ...certification, name: e.target.value || OTHER_CERTIFICATION })}
                      placeholder="Nom de la certification"
                      aria-label="Nom de la certification"
                    />
                  ) : (
                    <Select
                      value={kind?.name}
                      onValueChange={(name) => setCertification(index, { ...certification, name })}
                    >
                      <SelectTrigger aria-label="Certification">
                        <SelectValue placeholder="Certification" />
                      </SelectTrigger>
                      <SelectContent>
                        {suggested.map((item) => (
                          <SelectItem key={item.name} value={item.name}>
                            {item.name}
                          </SelectItem>
                        ))}
                        {suggested.length > 0 && <SelectSeparator />}
                        {others.map((item) => (
                          <SelectItem key={item.name} value={item.name}>
                            {item.name}
                          </SelectItem>
                        ))}
                        <SelectSeparator />
                        <SelectItem value={OTHER_CERTIFICATION}>Autre</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="relative">
                  <Input
                    value={certification.score}
                    onChange={(e) => setCertification(index, { ...certification, score: e.target.value })}
                    placeholder={kind?.example ?? "Score"}
                    aria-label="Score"
                    inputMode={kind?.max ? "decimal" : "text"}
                    className={cn("tabular-nums", kind?.max && "pr-12")}
                  />
                  {kind?.max && (
                    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[12px] text-subtle-foreground tabular-nums">
                      /{kind.max}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ ...language, certifications: certifications.filter((_, i) => i !== index) })}
                  aria-label="Retirer cette certification"
                  className="flex size-8 items-center justify-center rounded-md text-subtle-foreground transition-colors hover:bg-danger-soft hover:text-danger-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={() =>
          onChange({ ...language, certifications: [...certifications, { name: suggested[0]?.name ?? "", score: "" }] })
        }
        className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[12px] font-semibold text-primary-soft-foreground hover:bg-primary-soft/40"
      >
        <Plus className="size-3.5" /> Certification
      </button>
    </div>
  );
}

/** Stands in for a custom certificate's name while it is still empty. */
const OTHER_CERTIFICATION = "Autre";

const MONTH_CHOICES = Array.from({ length: 12 }, (_, index) => index + 1);

function SearchCard({ draft, set }: { draft: ProfileDraft; set: Setter }) {
  const today = new Date();
  const ymd = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const minMonths = weeksToMonths(draft.minDurationWeeks);

  // The end that follows from the start and the wished duration, offered as
  // a one-click answer: "Fin après 6 mois".
  const start = draft.availabilityStart ? new Date(`${draft.availabilityStart}T00:00:00`) : null;
  const endShortcuts = [
    ...(start && minMonths
      ? [{ label: `Après ${minMonths} mois`, value: ymd(new Date(start.getFullYear(), start.getMonth() + minMonths, start.getDate() - 1)) }]
      : []),
    ...(draft.availabilityEnd ? [{ label: "Pas de date de fin", value: null }] : []),
  ];

  return (
    <div className="flex flex-col gap-8">
      <Block title="Disponibilité">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Disponible à partir du">
            <DatePicker
              value={draft.availabilityStart}
              onChange={(value) => set("availabilityStart", value)}
              placeholder="Choisir une date"
              aria-label="Disponible à partir du"
              shortcuts={[
                { label: "Aujourd'hui", value: ymd(today) },
                { label: "1er du mois prochain", value: ymd(nextMonth) },
                ...(draft.availabilityStart ? [{ label: "Effacer", value: null }] : []),
              ]}
            />
          </Field>
          <Field label="Jusqu'au">
            <DatePicker
              value={draft.availabilityEnd}
              onChange={(value) => set("availabilityEnd", value)}
              placeholder="Pas de date de fin"
              aria-label="Jusqu'au"
              min={draft.availabilityStart}
              shortcuts={endShortcuts}
            />
          </Field>
          <Field label="Durée souhaitée">
            <Select
              value={minMonths ? String(minMonths) : undefined}
              onValueChange={(value) => set("minDurationWeeks", monthsToWeeks(Number(value)))}
            >
              <SelectTrigger aria-label="Durée souhaitée">
                <SelectValue placeholder="Choisir" />
              </SelectTrigger>
              <SelectContent>
                {MONTH_CHOICES.map((months) => (
                  <SelectItem key={months} value={String(months)}>
                    {months} mois
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Durée maximale">
            <Select
              value={draft.maxDurationWeeks ? String(weeksToMonths(draft.maxDurationWeeks)) : "none"}
              onValueChange={(value) => set("maxDurationWeeks", value === "none" ? null : monthsToWeeks(Number(value)))}
            >
              <SelectTrigger aria-label="Durée maximale">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Pas de maximum</SelectItem>
                <SelectSeparator />
                {MONTH_CHOICES.filter((months) => !minMonths || months >= minMonths).map((months) => (
                  <SelectItem key={months} value={String(months)}>
                    {months} mois
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </Block>

      <Block title="Droit au travail et notes">
        <Field label="Droit au travail / visa">
          <AutoTextarea
            minRows={2}
            value={draft.workAuthorization}
            onChange={(e) => set("workAuthorization", e.target.value)}
            placeholder="Ex : étudiante française, stage conventionné possible 6 mois."
            aria-label="Droit au travail / visa"
          />
        </Field>
        <Field label="Autre chose à dire ?">
          <AutoTextarea
            minRows={2}
            value={draft.availabilityNote}
            onChange={(e) => set("availabilityNote", e.target.value)}
            placeholder="Mobilité, contraintes de l'école, alternance…"
            aria-label="Autre chose à dire"
          />
        </Field>
      </Block>
    </div>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="secondary" size="sm" onClick={onClick} className="shrink-0">
      <Plus /> {label}
    </Button>
  );
}

function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Hint label={label}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="flex size-8 shrink-0 items-center justify-center rounded-md text-subtle-foreground transition-colors hover:bg-danger-soft hover:text-danger-foreground"
      >
        <Trash2 className="size-3.5" />
      </button>
    </Hint>
  );
}

function EmptyLine({ action, onClick, children }: { action: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-border-strong px-4 py-5 text-center transition-colors hover:border-primary hover:bg-primary-soft/30"
    >
      <span className="text-[12.5px] text-muted-foreground group-hover:text-foreground">{children}</span>
      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary-soft-foreground">
        <Plus className="size-3.5" /> {action}
      </span>
    </button>
  );
}
