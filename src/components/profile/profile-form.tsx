"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { CircleCheck, Plus, Trash2, WandSparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EDUCATION_LEVELS, LANGUAGE_LEVELS } from "@/lib/constants";
import { saveProfileDraft } from "@/lib/actions/profile";
import type { ProfileDraft } from "@/lib/profile-draft";
import { AutoTextarea } from "@/components/profile/auto-textarea";
import { CvEntryButton } from "@/components/profile/cv-entry-button";
import {
  emptyEducation,
  emptyExperience,
  emptyProject,
  formatEntryDate,
  keptEducations,
  keptExperiences,
  keptProjects,
  monthsToWeeks,
  PROFILE_SECTIONS,
  sectionProgress,
  toEducationEntry,
  toExperienceEntry,
  toProjectEntry,
  weeksToMonths,
  type DatedEntry,
  type ProfileSection,
  type ProjectEntry,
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
            {PROFILE_SECTIONS.map(({ key, label, hint }, index) => {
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
                    "group flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors md:items-start md:gap-3",
                    active ? "bg-primary-soft" : "hover:bg-surface-hover",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-colors md:mt-0.5",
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
                    <span className="mt-0.5 hidden text-[11.5px] leading-snug text-muted-foreground md:block">
                      {active ? hint : `${done}/${total} renseigné${done > 1 ? "s" : ""}`}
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
          <header className="relative flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4 sm:px-7">
            <div className="min-w-0">
              <h2 className="text-[22px] font-semibold tracking-tight text-foreground sm:text-[24px]">{current.label}</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{current.hint}</p>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-surface-muted px-3 py-1">
              <span className="text-[11.5px] font-medium tabular-nums text-muted-foreground">
                {progress[section].done}/{progress[section].total} renseigné{progress[section].done > 1 ? "s" : ""}
              </span>
            </div>
            <span className="pointer-events-none absolute -top-px left-5 h-[3px] w-12 rounded-b-full bg-primary sm:left-7" aria-hidden />
          </header>

          <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto border-t border-border pb-8">
            <div key={section} className="animate-fade-in px-5 pt-5 sm:px-7">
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
                onClick={() => setDraft(JSON.parse(saved) as ProfileDraft)}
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

function SaveState({ dirty }: { dirty: boolean }) {
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
      <span className={cn("size-1.5 rounded-full", dirty ? "bg-warning" : "bg-success")} aria-hidden />
      {dirty ? "Modifications non enregistrées" : "Tout est enregistré"}
    </p>
  );
}

/** The CV import, as one quiet button in the form's bar rather than a banner
 * above it: it is the fastest way to fill the profile, not a step of the form.
 * The file picker and the read summary are the ones of the first-run screen.
 *
 * Importing while the form holds unsaved edits would lose them (the import
 * reloads the form from the server), so it is disabled and the bar says why:
 * one button, no dialog asking which to keep.
 */function CvAction({ hasCv, parsedAt, disabled }: { hasCv: boolean; parsedAt: Date | null; disabled: boolean }) {
  if (disabled) {
    // A plain span, not a disabled button: a button would still hover, and
    // the reason sits in the native tooltip of the row.
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium text-subtle-foreground">
        <WandSparkles className="size-3.5" aria-hidden />
        CV (enregistre d&apos;abord)
      </span>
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

/** A block of the form, with its title, and the explanation next to the
 * fields it explains rather than in a paragraph at the top.
 *
 * suppressHydrationWarning: password managers such as Proton Pass add a
 * `data-protonpass-form` attribute to form containers before React hydrates,
 * the same kind of extension noise as the <body> attributes handled in the app
 * layout. Without it, every dev reload of the profile page logs a hydration
 * error for an attribute the app never rendered. */
function Block({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section suppressHydrationWarning className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-3 border-b border-border pb-2.5">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-[12px] font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="text-[11px] leading-relaxed text-muted-foreground">{hint}</span>}
    </label>
  );
}

function IdentityCard({ draft, email, set }: { draft: ProfileDraft; email: string; set: Setter }) {
  return (
    <div className="flex flex-col gap-7">
      <Block title="Qui tu es" subtitle="Ce que voit la première personne qui ouvre ton profil.">
        <Field
          label="Titre"
          hint="Une ligne, comme sur un CV : « Élève-ingénieure · données et Python ». Elle apparaît en grand sur ton profil."
        >
          <Input
            className="h-11 text-[15px] font-medium"
            value={draft.headline}
            onChange={(e) => set("headline", e.target.value)}
            placeholder="Élève-ingénieur · développeur web"
          />
        </Field>
        <Field label="Présentation" hint="Deux ou trois phrases : ce que tu cherches et ce que tu sais déjà faire. Le champ s'agrandit avec ton texte.">
          <AutoTextarea
            value={draft.summary}
            onChange={(e) => set("summary", e.target.value)}
            placeholder="Je cherche un stage de six mois en data engineering…"
          />
        </Field>
      </Block>

      <Block title="Comment te joindre" subtitle="Tes candidatures et tes lettres signées prennent ces coordonnées.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Prénom">
            <Input value={draft.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="given-name" />
          </Field>
          <Field label="Nom">
            <Input value={draft.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="family-name" />
          </Field>
          <Field label="Email" hint="C'est ton adresse de connexion, elle ne change pas ici.">
            <Input value={email} readOnly disabled className="opacity-70" />
          </Field>
          <Field label="Téléphone">
            <Input value={draft.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" placeholder="06 12 34 56 78" />
          </Field>
          <Field label="Ville" className="sm:col-span-2">
            <Input value={draft.location} onChange={(e) => set("location", e.target.value)} autoComplete="address-level2" placeholder="Lyon, France" />
          </Field>
        </div>
      </Block>

      <Block title="Tes liens" subtitle="Les recruteurs les ouvrent souvent avant le CV.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="LinkedIn">
            <Input value={draft.linkedinUrl} onChange={(e) => set("linkedinUrl", e.target.value)} placeholder="linkedin.com/in/…" inputMode="url" />
          </Field>
          <Field label="GitHub">
            <Input value={draft.githubUrl} onChange={(e) => set("githubUrl", e.target.value)} placeholder="github.com/…" inputMode="url" />
          </Field>
          <Field label="Portfolio">
            <Input value={draft.portfolioUrl} onChange={(e) => set("portfolioUrl", e.target.value)} placeholder="ton-site.fr" inputMode="url" />
          </Field>
        </div>
      </Block>
    </div>
  );
}

function PathCard({ draft, set }: { draft: ProfileDraft; set: Setter }) {
  // The cards keep what is typed as typed (an empty card stays on screen while
  // it is being filled), and each keystroke writes the cleaned list back into
  // the draft, so "non enregistré" and the sidebar count stay honest.
  const [experiences, setExperiences] = useState<DatedEntry[]>(() => draft.experiences.map(toExperienceEntry));
  const [educations, setEducations] = useState<DatedEntry[]>(() => draft.educationHistory.map(toEducationEntry));
  const [projects, setProjects] = useState<ProjectEntry[]>(() => draft.projects.map(toProjectEntry));

  const updateExperiences = (entries: DatedEntry[]) => {
    setExperiences(entries);
    set("experiences", keptExperiences(entries));
  };
  const updateEducations = (entries: DatedEntry[]) => {
    setEducations(entries);
    set("educationHistory", keptEducations(entries));
  };
  const updateProjects = (entries: ProjectEntry[]) => {
    setProjects(entries);
    set("projects", keptProjects(entries));
  };

  return (
    <div className="flex flex-col gap-8">
      <Block
        title="Expériences"
        subtitle="Stages, alternances, petits boulots : du plus récent au plus ancien."
        action={
          <AddButton label="Ajouter" onClick={() => updateExperiences([emptyExperience(), ...experiences])} />
        }
      >
        {experiences.length === 0 ? (
          <EmptyLine action="Ajouter une expérience" onClick={() => updateExperiences([emptyExperience()])}>
            Rien encore. Un stage d&apos;été compte.
          </EmptyLine>
        ) : (
          experiences.map((entry, index) => (
            <EntryCard
              key={index}
              kind="experience"
              titlePlaceholder="Intitulé du poste"
              placePlaceholder="Entreprise"
              entry={entry}
              onChange={(next) => updateExperiences(experiences.map((item, i) => (i === index ? next : item)))}
              onRemove={() => updateExperiences(experiences.filter((_, i) => i !== index))}
            />
          ))
        )}
      </Block>

      <Block
        title="Formation"
        subtitle="Ton diplôme principal, puis les formations qui l'ont précédé."
        action={<AddButton label="Ajouter" onClick={() => updateEducations([...educations, emptyEducation()])} />}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Niveau le plus élevé">
            <Select value={draft.educationLevel || undefined} onValueChange={(value) => set("educationLevel", value)}>
              <SelectTrigger aria-label="Niveau le plus élevé">
                <SelectValue placeholder="Choisir">
                  {EDUCATION_LEVELS.find((level) => level.value === draft.educationLevel)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {EDUCATION_LEVELS.map((level) => (
                  <SelectItem key={level.value} value={level.value}>
                    {level.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Domaine">
            <Input value={draft.fieldOfStudy} onChange={(e) => set("fieldOfStudy", e.target.value)} placeholder="Informatique" />
          </Field>
          <Field label="Année de diplôme" hint="Prévue si le diplôme est encore à venir.">
            <Input
              type="number"
              inputMode="numeric"
              value={draft.graduationYear ?? ""}
              onChange={(e) => set("graduationYear", e.target.value ? Number(e.target.value) : null)}
              placeholder="2027"
            />
          </Field>
          <Field label="Années d'expérience" hint="Au total, sans compter deux fois les périodes qui se chevauchent. Laisse à 0 si tu débutes.">
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={draft.yearsOfExperience ?? ""}
              onChange={(e) => set("yearsOfExperience", e.target.value ? Number(e.target.value) : null)}
              placeholder="0"
            />
          </Field>
        </div>

        {educations.length === 0 ? (
          <EmptyLine action="Ajouter une formation" onClick={() => updateEducations([emptyEducation()])}>
            Ton diplôme actuel, et ceux d&apos;avant.
          </EmptyLine>
        ) : (
          educations.map((entry, index) => (
            <EntryCard
              key={index}
              kind="formation"
              titlePlaceholder="Diplôme ou formation"
              placePlaceholder="Établissement"
              entry={entry}
              onChange={(next) => updateEducations(educations.map((item, i) => (i === index ? next : item)))}
              onRemove={() => updateEducations(educations.filter((_, i) => i !== index))}
            />
          ))
        )}
      </Block>

      <Block
        title="Projets"
        subtitle="Ce que tu as construit, même pour un cours : c'est souvent la preuve la plus concrète."
        action={<AddButton label="Ajouter" onClick={() => updateProjects([emptyProject(), ...projects])} />}
      >
        {projects.length === 0 ? (
          <EmptyLine action="Ajouter un projet" onClick={() => updateProjects([emptyProject()])}>
            Aucun projet affiché pour l&apos;instant.
          </EmptyLine>
        ) : (
          projects.map((entry, index) => (
            <div key={index} className="flex flex-col gap-2.5 rounded-xl border border-border bg-background/40 p-3.5">
              <div className="flex items-center gap-2">
                <Input
                  className="flex-1 font-medium"
                  value={entry.name}
                  onChange={(e) => updateProjects(projects.map((item, i) => (i === index ? { ...item, name: e.target.value } : item)))}
                  placeholder="Nom du projet"
                  aria-label="Nom du projet"
                />
                <RemoveButton onClick={() => updateProjects(projects.filter((_, i) => i !== index))} label="Retirer ce projet" />
              </div>
              <AutoTextarea
                minRows={2}
                value={entry.description}
                onChange={(e) => updateProjects(projects.map((item, i) => (i === index ? { ...item, description: e.target.value } : item)))}
                placeholder="Objectif, ce que tu as fait, ce que ça a donné"
                aria-label="Description du projet"
              />
              <Input
                value={entry.technologies}
                onChange={(e) => updateProjects(projects.map((item, i) => (i === index ? { ...item, technologies: e.target.value } : item)))}
                placeholder="Technologies, séparées par des virgules"
                aria-label="Technologies du projet"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  value={entry.url}
                  onChange={(e) => updateProjects(projects.map((item, i) => (i === index ? { ...item, url: e.target.value } : item)))}
                  placeholder="Lien vers le projet"
                  aria-label="Lien vers le projet"
                  inputMode="url"
                />
                <Input
                  value={entry.repositoryUrl}
                  onChange={(e) => updateProjects(projects.map((item, i) => (i === index ? { ...item, repositoryUrl: e.target.value } : item)))}
                  placeholder="Dépôt (GitHub…)"
                  aria-label="Dépôt du projet"
                  inputMode="url"
                />
              </div>
            </div>
          ))
        )}
      </Block>
    </div>
  );
}

/** A job or a study: the same four fields, so one card serves both. */
function EntryCard({
  kind,
  entry,
  titlePlaceholder,
  placePlaceholder,
  onChange,
  onRemove,
}: {
  kind: "experience" | "formation";
  entry: DatedEntry;
  titlePlaceholder: string;
  placePlaceholder: string;
  onChange: (entry: DatedEntry) => void;
  onRemove: () => void;
}) {
  const start = formatEntryDate(entry.start);
  const end = formatEntryDate(entry.end);
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-background/40 p-3.5">
      <div className="flex items-center gap-2">
        <Input
          className="flex-1 font-medium"
          value={entry.title}
          onChange={(e) => onChange({ ...entry, title: e.target.value })}
          placeholder={titlePlaceholder}
          aria-label={titlePlaceholder}
        />
        <Input
          className="flex-1"
          value={entry.place}
          onChange={(e) => onChange({ ...entry, place: e.target.value })}
          placeholder={placePlaceholder}
          aria-label={placePlaceholder}
        />
        <RemoveButton onClick={onRemove} label={kind === "experience" ? "Retirer cette expérience" : "Retirer cette formation"} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input
          value={entry.start}
          onChange={(e) => onChange({ ...entry, start: e.target.value })}
          placeholder="Début (09/2024)"
          aria-label="Début"
        />
        <Input
          value={entry.end}
          onChange={(e) => onChange({ ...entry, end: e.target.value })}
          placeholder="Fin (06/2025)"
          aria-label="Fin"
        />
      </div>
      <AutoTextarea
        minRows={2}
        value={entry.description}
        onChange={(e) => onChange({ ...entry, description: e.target.value })}
        placeholder="Ce que tu as fait, et ce que ça a changé"
        aria-label="Description"
      />
      {(entry.start || entry.end) && (
        <p className="text-[11px] text-subtle-foreground">
          Enregistré comme : {start ?? "début non renseigné"} → {end ?? "aujourd'hui"}
        </p>
      )}
    </div>
  );
}

/** Skills as chips: typed then Enter, or backspace on the last one to undo. A
 * comma-separated field asked people to get separators right; nobody does. */
function SkillsCard({ draft, set }: { draft: ProfileDraft; set: Setter }) {
  const [typing, setTyping] = useState("");
  const addSkill = (value: string) => {
    const parts = value
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    set("skills", [...draft.skills, ...parts.filter((part) => !draft.skills.some((skill) => skill.toLowerCase() === part.toLowerCase()))]);
    setTyping("");
  };

  return (
    <div className="flex flex-col gap-8">
      <Block title="Compétences" subtitle="Langages, outils, logiciels : ce qui apparaîtra dans tes CV et tes lettres.">
        <div className="flex flex-wrap gap-1.5">
          {draft.skills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted py-1 pl-3 pr-1.5 text-[12.5px] font-medium text-foreground"
            >
              {skill}
              <button
                type="button"
                onClick={() => set("skills", draft.skills.filter((item) => item !== skill))}
                className="flex size-4.5 items-center justify-center rounded-full text-subtle-foreground transition-colors hover:bg-danger-soft hover:text-danger-foreground"
                aria-label={`Retirer ${skill}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
        <Input
          value={typing}
          onChange={(e) => setTyping(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addSkill(typing);
            }
            if (e.key === "Backspace" && !typing && draft.skills.length > 0) {
              set("skills", draft.skills.slice(0, -1));
            }
          }}
          onBlur={() => typing.trim() && addSkill(typing)}
          placeholder="Tape une compétence puis Entrée"
          aria-label="Ajouter une compétence"
        />
        <p className="text-[11px] text-muted-foreground">
          {draft.skills.length} compétence{draft.skills.length > 1 ? "s" : ""} · les doublons sont retirés à l&apos;enregistrement.
        </p>
      </Block>

      <Block
        title="Langues"
        subtitle="Avec un niveau, pour les offres qui en exigent une."
        action={
          <AddButton
            label="Ajouter"
            onClick={() => set("languages", [...draft.languages, { language: "", level: "INTERMEDIATE", detail: "" }])}
          />
        }
      >
        {draft.languages.length === 0 ? (
          <EmptyLine
            action="Ajouter une langue"
            onClick={() => set("languages", [{ language: "", level: "INTERMEDIATE", detail: "" }])}
          >
            Aucune langue encore.
          </EmptyLine>
        ) : (
          draft.languages.map((language, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_8.5rem_auto] items-center gap-2">
              <Input
                value={language.language}
                onChange={(e) => set("languages", draft.languages.map((item, i) => (i === index ? { ...item, language: e.target.value } : item)))}
                placeholder="Anglais"
                aria-label="Langue"
              />
              <Select
                value={language.level}
                onValueChange={(value) => set("languages", draft.languages.map((item, i) => (i === index ? { ...item, level: value } : item)))}
              >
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
              <RemoveButton onClick={() => set("languages", draft.languages.filter((_, i) => i !== index))} label="Retirer cette langue" />
            </div>
          ))
        )}
      </Block>
    </div>
  );
}

function SearchCard({ draft, set }: { draft: ProfileDraft; set: Setter }) {
  return (
    <div className="flex flex-col gap-8">
      <Block title="Disponibilité" subtitle="Les offres qui ne collent pas avec ces dates sont signalées avant que tu postules.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Disponible à partir du">
            <Input type="date" value={draft.availabilityStart ?? ""} onChange={(e) => set("availabilityStart", e.target.value || null)} />
          </Field>
          <Field label="Jusqu'au" hint="Laisse vide si tu ne sais pas encore.">
            <Input type="date" value={draft.availabilityEnd ?? ""} onChange={(e) => set("availabilityEnd", e.target.value || null)} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Durée souhaitée (mois)">
            <Input
              type="number"
              min={1}
              max={12}
              inputMode="numeric"
              value={weeksToMonths(draft.minDurationWeeks) ?? ""}
              onChange={(e) => set("minDurationWeeks", monthsToWeeks(e.target.value ? Number(e.target.value) : null))}
              placeholder="6"
            />
          </Field>
          <Field label="Durée maximale (mois, facultatif)">
            <Input
              type="number"
              min={1}
              max={12}
              inputMode="numeric"
              value={weeksToMonths(draft.maxDurationWeeks) ?? ""}
              onChange={(e) => set("maxDurationWeeks", monthsToWeeks(e.target.value ? Number(e.target.value) : null))}
              placeholder="Facultatif"
            />
          </Field>
        </div>
      </Block>

      <Block title="Droit au travail et notes" subtitle="Pas un conseil juridique : dis simplement ce qui est vrai pour toi.">
        <Field label="Droit au travail / visa">
          <AutoTextarea
            minRows={2}
            value={draft.workAuthorization}
            onChange={(e) => set("workAuthorization", e.target.value)}
            placeholder="Ex : étudiante française, stage conventionné possible 6 mois."
          />
        </Field>
        <Field label="Autre chose à dire ?">
          <AutoTextarea
            minRows={2}
            value={draft.availabilityNote}
            onChange={(e) => set("availabilityNote", e.target.value)}
            placeholder="Mobilité, contraintes de l'école, alternance…"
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
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-8 shrink-0 items-center justify-center rounded-md text-subtle-foreground transition-colors hover:bg-danger-soft hover:text-danger-foreground"
    >
      <Trash2 className="size-3.5" />
    </button>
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
