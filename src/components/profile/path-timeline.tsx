"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDownWideNarrow,
  Award,
  BriefcaseBusiness,
  Check,
  Code2,
  ExternalLink,
  GraduationCap,
  GripVertical,
  Info,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Hint } from "@/components/ui/tooltip";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { MonthPicker, thisMonth } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AutoTextarea } from "@/components/profile/auto-textarea";
import { ChipsInput } from "@/components/profile/chips-input";
import { useSortable } from "@/components/profile/use-sortable";
import { cn } from "@/lib/utils";
import { EDUCATION_LEVELS, labelFor } from "@/lib/constants";
import {
  emptyPathEntry,
  entryDuration,
  formatEntryDate,
  inferEducationLevel,
  isOngoing,
  normalizeEntryDate,
  PERSONAL_SETTINGS,
  personalSetting,
  sortByRecency,
  toggleHighest,
  type PathEntry,
  type PathKind,
} from "@/lib/profile-form";

/** The words and examples of each list. The examples are a student's, so the
 * placeholders show what a good entry looks like rather than repeat the label. */
const KINDS: Record<
  PathKind,
  {
    title: string;
    icon: typeof BriefcaseBusiness;
    add: string;
    titleLabel: string;
    titleExample: string;
    placeLabel: string;
    placeExample: string;
    itemsLabel: string;
    itemsHint: string;
    itemExample: string;
    itemAdd: string;
    noun: [string, string];
    empty: string;
    remove: string;
  }
> = {
  experience: {
    title: "Expériences professionnelles",
    icon: BriefcaseBusiness,
    add: "Ajouter une expérience",
    titleLabel: "Intitulé du poste",
    titleExample: "Assistant marketing",
    placeLabel: "Entreprise ou structure",
    placeExample: "Nova Retail",
    itemsLabel: "Missions",
    itemsHint: "Mets-en beaucoup : pour chaque offre, l'app garde celles qui comptent.",
    itemExample: "Préparer le reporting mensuel des ventes",
    itemAdd: "Ajouter une mission",
    noun: ["mission", "missions"],
    empty: "Un stage d'été ou un job étudiant compte déjà.",
    remove: "Supprimer",
  },
  education: {
    title: "Formation",
    icon: GraduationCap,
    add: "Ajouter une formation",
    titleLabel: "Diplôme ou formation",
    titleExample: "Master Marketing digital",
    placeLabel: "Établissement",
    placeExample: "Université de Lyon",
    itemsLabel: "Ce que tu y as fait",
    itemsHint: "Spécialité, cours marquants, projets, mention : l'app choisit ce qui sert chaque candidature.",
    itemExample: "Spécialité études de marché",
    itemAdd: "Ajouter un point",
    noun: ["point", "points"],
    empty: "Ton diplôme actuel suffit pour commencer.",
    remove: "Supprimer",
  },
  personal: {
    title: "Expériences personnelles",
    icon: Sparkles,
    add: "Ajouter une expérience personnelle",
    titleLabel: "Intitulé",
    titleExample: "Trésorier du bureau des sports",
    placeLabel: "Cadre",
    placeExample: "Choisir",
    itemsLabel: "Ce que tu as fait",
    itemsHint: "Ce qui montre ce que tu sais faire, même hors du travail.",
    itemExample: "Gérer un budget de 12 000 € sur l'année",
    itemAdd: "Ajouter un point",
    noun: ["point", "points"],
    empty: "Un projet, une asso, un tournoi : tout ce qui te raconte.",
    remove: "Supprimer",
  },
};

const plural = (count: number, [one, many]: [string, string]) => `${count} ${count > 1 ? many : one}`;

/**
 * One list of the path as a timeline: each entry reads like a CV line (title,
 * place, dates, items) and opens into a form with named fields when edited.
 *
 * The order is the person's: the grip on each card drags it (or moves it with
 * the arrow keys), and the order shown is the order stored, the one the CVs
 * follow. "Trier par date" puts it back to most recent first in one click.
 */
export function PathTimeline({
  kind,
  entries,
  onChange,
}: {
  kind: PathKind;
  entries: PathEntry[];
  onChange: (entries: PathEntry[]) => void;
}) {
  const words = KINDS[kind];
  const Icon = words.icon;
  // A personal experience's place is a setting picked from a list: picking
  // one is not writing the entry.
  const isBlank = (entry: PathEntry) => !entry.title.trim() && (kind === "personal" || !entry.place.trim());
  const [editing, setEditing] = useState<string | null>(null);
  const [focusItems, setFocusItems] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const sortable = useSortable({ items: entries, keyOf: (entry) => entry.key, onReorder: onChange });

  // Leaving an entry drops it if nothing was typed in it.
  const withoutBlankEditing = (list: PathEntry[]) => list.filter((entry) => entry.key !== editing || !isBlank(entry));

  const close = () => {
    setEditing(null);
    onChange(withoutBlankEditing(entries));
  };

  const open = (key: string, withItems = false) => {
    // From "add a mission": the entry opens with an empty item, focused.
    let next = withItems ? entries.map((entry) => (entry.key === key ? { ...entry, items: [...entry.items, ""] } : entry)) : entries;
    if (editing && editing !== key) next = withoutBlankEditing(next);
    if (next !== entries) onChange(next);
    setFocusItems(withItems);
    setEditing(key);
  };

  const add = () => {
    const entry = emptyPathEntry();
    onChange([entry, ...withoutBlankEditing(entries)]);
    setFocusItems(false);
    setEditing(entry.key);
  };

  const update = (next: PathEntry) => onChange(entries.map((entry) => (entry.key === next.key ? next : entry)));

  const remove = async (entry: PathEntry) => {
    if (!isBlank(entry)) {
      const name = entry.title.trim() || entry.place.trim();
      const accepted = await confirm({
        title: "Supprimer cette entrée ?",
        message: `« ${name} » disparaîtra de ton profil et des prochains CV.`,
        confirmLabel: "Supprimer",
      });
      if (!accepted) return;
    }
    if (editing === entry.key) setEditing(null);
    onChange(entries.filter((item) => item.key !== entry.key));
  };

  const sorted = sortByRecency(entries);
  const isSorted = sorted.every((entry, index) => entry.key === entries[index]?.key);

  return (
    <section className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
            <Icon className="size-[18px]" aria-hidden />
          </span>
          <h3 className="text-[15px] font-semibold tracking-tight text-foreground">{words.title}</h3>
        </div>
        {entries.length > 0 && (
          <div className="flex shrink-0 items-center gap-1.5">
            {entries.length > 1 && !isSorted && (
              <Hint label="Trier par date, la plus récente en haut">
                <Button variant="ghost" size="icon-sm" onClick={() => onChange(sorted)} aria-label="Trier par date">
                  <ArrowDownWideNarrow />
                </Button>
              </Hint>
            )}
            <Button variant="secondary" size="sm" onClick={add} aria-label={words.add}>
              <Plus /> Ajouter
            </Button>
          </div>
        )}
      </header>

      {entries.length === 0 ? (
        <button
          type="button"
          onClick={add}
          className="group flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-border-strong px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-soft/30"
        >
          <span className="text-[12.5px] text-muted-foreground group-hover:text-foreground">{words.empty}</span>
          <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary-soft-foreground">
            <Plus className="size-3.5" /> {words.add}
          </span>
        </button>
      ) : (
        <ol className="relative flex flex-col gap-3 pl-6 before:absolute before:top-4 before:bottom-4 before:left-[7px] before:w-0.5 before:rounded-full before:bg-border">
          {entries.map((entry) => {
            const lifted = sortable.dragging === entry.key;
            return (
              <li key={entry.key} ref={sortable.itemRef(entry.key)} className={cn("relative", lifted && "z-10")}>
                <TimelineDot ongoing={isOngoing(entry)} active={editing === entry.key || lifted} />
                <div
                  className={cn(
                    "rounded-2xl transition-[box-shadow,scale] duration-150",
                    lifted && "scale-[1.01] shadow-[0_18px_40px_-18px_rgb(0_0_0/0.35)]",
                  )}
                >
                  {editing === entry.key ? (
                    <EntryEditor
                      kind={kind}
                      entry={entry}
                      focusItems={focusItems}
                      grip={<Grip label={entry.title} {...sortable.handleProps(entry.key)} />}
                      onChange={update}
                      onDone={close}
                      onRemove={() => remove(entry)}
                    />
                  ) : (
                    <EntryView
                      kind={kind}
                      entry={entry}
                      grip={<Grip label={entry.title} {...sortable.handleProps(entry.key)} />}
                      onEdit={(withItems) => open(entry.key, withItems)}
                      onToggleHighest={kind === "education" ? () => onChange(toggleHighest(entries, entry.key)) : undefined}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {confirmDialog}
    </section>
  );
}

/** The six dots that drag a card. Arrow keys move it once focused. */
function Grip({ label, ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Hint label="Glisser pour déplacer">
      <button
        type="button"
        aria-label={`Déplacer ${label.trim() || "cette entrée"} (flèches haut et bas)`}
        className="-ml-1.5 flex h-8 w-6 shrink-0 items-center justify-center rounded-md text-subtle-foreground transition-colors select-none hover:bg-surface-hover hover:text-foreground"
        {...props}
      >
        <GripVertical className="size-4" />
      </button>
    </Hint>
  );
}

/** The mark on the rail: filled and pulsing for what is still going on. */
function TimelineDot({ ongoing, active }: { ongoing: boolean; active: boolean }) {
  return (
    <span className="absolute top-[18px] -left-6 flex size-4 items-center justify-center" aria-hidden>
      {ongoing && <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/40" />}
      <span
        className={cn(
          "relative size-3.5 rounded-full border-2 transition-colors",
          ongoing || active ? "border-primary bg-primary" : "border-border-strong bg-surface",
        )}
      />
    </span>
  );
}

function DateLine({ entry }: { entry: PathEntry }) {
  const start = formatEntryDate(normalizeEntryDate(entry.start));
  const end = formatEntryDate(normalizeEntryDate(entry.end));
  if (!start && !end) return null;
  const duration = entryDuration(entry.start, entry.end);
  return (
    <div className="flex shrink-0 flex-col items-start gap-0.5 sm:items-end">
      <span
        className={cn(
          "rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap tabular-nums",
          isOngoing(entry) ? "bg-primary-soft text-primary-soft-foreground" : "bg-surface-muted text-muted-foreground",
        )}
      >
        {start ?? "?"} → {end ?? "aujourd'hui"}
      </span>
      {duration && <span className="px-1 text-[11px] text-subtle-foreground">{duration}</span>}
    </div>
  );
}

function EntryView({
  kind,
  entry,
  grip,
  onEdit,
  onToggleHighest,
}: {
  kind: PathKind;
  entry: PathEntry;
  grip: React.ReactNode;
  onEdit: (withItems: boolean) => void;
  onToggleHighest?: () => void;
}) {
  const words = KINDS[kind];
  const items = entry.items.filter((item) => item.trim());
  const technologies = entry.technologies
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const links = [entry.url, entry.repositoryUrl].filter((link) => link.trim());
  const level = kind === "education" ? entry.level || inferEducationLevel(entry.title) : "";

  return (
    <article
      className={cn(
        "relative flex animate-fade-in gap-2 rounded-2xl border bg-surface p-4 pl-3 transition-colors",
        entry.highest ? "border-primary/50" : "border-border hover:border-border-strong",
      )}
    >
      {grip}
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <button type="button" onClick={() => onEdit(false)} className="min-w-0 text-left">
            <h4 className="text-[15px] leading-snug font-semibold text-foreground">{entry.title.trim() || words.titleLabel}</h4>
            {(entry.place.trim() || level) && (
              <p className="mt-0.5 text-[13px] font-medium text-muted-foreground">
                {[entry.place.trim(), level && labelFor(EDUCATION_LEVELS, level)].filter(Boolean).join(" · ")}
              </p>
            )}
          </button>
          <div className="flex shrink-0 items-start gap-1">
            <DateLine entry={entry} />
            {onToggleHighest && (
              <Hint label={entry.highest ? "Ton diplôme le plus élevé. Clique pour retirer." : "Marquer comme diplôme le plus élevé"}>
                <button
                  type="button"
                  onClick={onToggleHighest}
                  aria-pressed={entry.highest}
                  aria-label="Diplôme le plus élevé"
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] font-semibold transition-colors",
                    entry.highest
                      ? "bg-primary text-primary-foreground hover:bg-primary-hover"
                      : "text-subtle-foreground hover:bg-primary-soft hover:text-primary-soft-foreground",
                  )}
                >
                  <Award className={cn("size-4", entry.highest && "animate-pop")} />
                  {entry.highest && <span className="hidden sm:inline">Plus haut diplôme</span>}
                </button>
              </Hint>
            )}
            <Button variant="ghost" size="sm" onClick={() => onEdit(false)} className="text-muted-foreground hover:text-foreground">
              <Pencil /> Modifier
            </Button>
          </div>
        </div>

        {items.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-1.5">
            {items.map((item, index) => (
              <li key={index} className="flex gap-2.5 text-[13px] leading-relaxed text-foreground">
                <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
                <span className="min-w-0">{item}</span>
              </li>
            ))}
          </ul>
        ) : (
          <button
            type="button"
            onClick={() => onEdit(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border-strong px-2.5 py-1.5 text-[12px] font-semibold text-primary-soft-foreground transition-colors hover:border-primary hover:bg-primary-soft/30"
          >
            <Plus className="size-3.5" /> {words.itemAdd}
          </button>
        )}

        {(technologies.length > 0 || links.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {technologies.map((technology) => (
              <span key={technology} className="rounded-full bg-surface-muted px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground">
                {technology}
              </span>
            ))}
            {links.map((link) => (
              <a
                key={link}
                href={/^https?:\/\//i.test(link) ? link : `https://${link}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium text-primary-soft-foreground hover:underline"
              >
                {link === entry.repositoryUrl ? <Code2 className="size-3" /> : <ExternalLink className="size-3" />}
                {link.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
              </a>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

function Labeled({
  label,
  info,
  children,
  className,
}: {
  label: string;
  info?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="flex items-center gap-1 text-[12px] font-semibold text-foreground">
        {label}
        {info && <InfoDot text={info} />}
      </span>
      {children}
    </div>
  );
}

/** A small "i" next to a label, for the one explanation worth keeping. */
export function InfoDot({ text }: { text: string }) {
  return (
    <Hint label={text}>
      <button type="button" aria-label={text} className="flex size-4 items-center justify-center rounded-full text-subtle-foreground hover:text-foreground">
        <Info className="size-3.5" />
      </button>
    </Hint>
  );
}

const OTHER_SETTING = "__other__";

function EntryEditor({
  kind,
  entry,
  focusItems,
  grip,
  onChange,
  onDone,
  onRemove,
}: {
  kind: PathKind;
  entry: PathEntry;
  focusItems: boolean;
  grip: React.ReactNode;
  onChange: (entry: PathEntry) => void;
  onDone: () => void;
  onRemove: () => void;
}) {
  const words = KINDS[kind];
  const titleRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof PathEntry>(key: K, value: PathEntry[K]) => onChange({ ...entry, [key]: value });
  const setting = kind === "personal" ? personalSetting(entry.place) : null;
  // "Autre" stays chosen while its text is still empty.
  const [customSetting, setCustomSetting] = useState(kind === "personal" && Boolean(entry.place.trim()) && !setting);
  const inferredLevel = inferEducationLevel(entry.title);
  const technologies = entry.technologies
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  // A new entry starts on its title; "add a mission" from the summary starts
  // on a new mission (MissionList takes that one).
  useEffect(() => {
    if (!focusItems) titleRef.current?.focus();
    // Only on opening: refocusing on each keystroke would fight the person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startShortcuts = [{ label: "Ce mois-ci", value: thisMonth() }];
  const endShortcuts = [
    { label: "En cours", value: null },
    { label: "Ce mois-ci", value: thisMonth() },
  ];

  return (
    <div
      className="flex animate-fade-in gap-2 rounded-2xl border border-primary bg-surface p-4 pl-3 shadow-[0_10px_30px_-18px_var(--color-primary)] sm:p-5 sm:pl-3"
      onKeyDown={(event) => {
        // Escape in an open picker or list (rendered in a portal, whose keys
        // still bubble here through React) closes that, not the entry.
        if (event.key === "Escape" && event.currentTarget.contains(event.target as Node)) onDone();
      }}
    >
      {grip}
      <div className="min-w-0 flex-1">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Labeled label={words.titleLabel}>
            <Input
              ref={titleRef}
              value={entry.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder={setting?.titleExample ?? words.titleExample}
              className="font-medium"
            />
          </Labeled>
          {kind === "personal" ? (
            <Labeled label={words.placeLabel}>
              <div className="flex gap-2">
                <Select
                  value={customSetting ? OTHER_SETTING : (setting?.value ?? "")}
                  onValueChange={(value) => {
                    const other = value === OTHER_SETTING;
                    setCustomSetting(other);
                    set("place", other ? "" : value);
                  }}
                >
                  <SelectTrigger aria-label="Cadre" className={cn(customSetting && "w-32 shrink-0")}>
                    <SelectValue placeholder="Choisir un cadre" />
                  </SelectTrigger>
                  <SelectContent>
                    {PERSONAL_SETTINGS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.value}
                      </SelectItem>
                    ))}
                    <SelectSeparator />
                    <SelectItem value={OTHER_SETTING}>Autre</SelectItem>
                  </SelectContent>
                </Select>
                {customSetting && (
                  <Input
                    autoFocus
                    value={entry.place}
                    onChange={(e) => set("place", e.target.value)}
                    placeholder="Précise le cadre"
                    aria-label="Autre cadre"
                  />
                )}
              </div>
            </Labeled>
          ) : (
            <Labeled label={words.placeLabel}>
              <Input value={entry.place} onChange={(e) => set("place", e.target.value)} placeholder={words.placeExample} />
            </Labeled>
          )}
          <Labeled label="Début">
            <MonthPicker
              value={entry.start}
              onChange={(value) => set("start", value)}
              placeholder="Choisir un mois"
              shortcuts={entry.start ? [...startShortcuts, { label: "Effacer", value: null }] : startShortcuts}
              aria-label="Début"
            />
          </Labeled>
          <Labeled label="Fin">
            <MonthPicker
              value={entry.end}
              onChange={(value) => set("end", value)}
              placeholder="Choisir un mois"
              emptyLabel={entry.start.trim() ? "En cours" : undefined}
              shortcuts={endShortcuts}
              min={entry.start}
              aria-label="Fin"
            />
          </Labeled>
          {kind === "education" && (
            <Labeled label="Niveau">
              <Select value={entry.level || inferredLevel || undefined} onValueChange={(value) => set("level", value)}>
                <SelectTrigger aria-label="Niveau">
                  <SelectValue placeholder="Choisir">
                    {entry.level || inferredLevel ? labelFor(EDUCATION_LEVELS, entry.level || inferredLevel) : undefined}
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
            </Labeled>
          )}
        </div>

        <MissionList
          words={words}
          itemExample={setting?.itemExample ?? words.itemExample}
          items={entry.items}
          autoAdd={focusItems}
          onChange={(items) => set("items", items)}
        />

        {kind === "personal" && (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Labeled label="Compétences mobilisées" className="sm:col-span-2">
              <ChipsInput
                values={technologies}
                onChange={(values) => set("technologies", values.join(", "))}
                placeholder="Gestion de budget, Canva, prise de parole…"
                aria-label="Compétences mobilisées"
              />
            </Labeled>
            <Labeled label="Lien">
              <Input value={entry.url} onChange={(e) => set("url", e.target.value)} placeholder="site, article, vidéo, portfolio…" type="url" inputMode="url" />
            </Labeled>
            {(setting?.code || entry.repositoryUrl.trim()) && (
              <Labeled label="Code source">
                <Input
                  value={entry.repositoryUrl}
                  onChange={(e) => set("repositoryUrl", e.target.value)}
                  placeholder="github.com/…"
                  type="url"
                  inputMode="url"
                />
              </Labeled>
            )}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-3">
          <Button variant="ghost" size="sm" onClick={onRemove} className="text-danger-foreground hover:bg-danger-soft">
            <Trash2 /> {words.remove}
          </Button>
          <Button size="sm" onClick={onDone}>
            <Check /> Terminé
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * The missions of an entry, one field each, edited like a list in a notes app:
 * Enter starts the next one, Backspace in an empty one removes it, and a
 * pasted list becomes as many missions as it has lines.
 */
function MissionList({
  words,
  itemExample,
  items,
  autoAdd,
  onChange,
}: {
  words: (typeof KINDS)[PathKind];
  itemExample: string;
  items: string[];
  autoAdd: boolean;
  onChange: (items: string[]) => void;
}) {
  const fields = useRef<(HTMLTextAreaElement | null)[]>([]);
  // The field to focus once the list has re-rendered: the new mission after
  // Enter, the previous one after Backspace, the last one when opened to add.
  const pendingFocus = useRef<number | null>(autoAdd ? items.length - 1 : null);
  const filled = items.filter((item) => item.trim()).length;

  useEffect(() => {
    if (pendingFocus.current === null) return;
    const field = fields.current[pendingFocus.current];
    pendingFocus.current = null;
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
  });

  const setFocusIndex = (index: number) => {
    pendingFocus.current = index;
  };

  const insertAfter = (index: number, values: string[] = [""]) => {
    onChange([...items.slice(0, index + 1), ...values, ...items.slice(index + 1)]);
    setFocusIndex(index + values.length);
  };

  return (
    <div className="mt-5 flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-1 text-[12px] font-semibold text-foreground">
          {words.itemsLabel}
          <InfoDot text={words.itemsHint} />
        </span>
        {filled > 0 && <span className="text-[11.5px] font-medium tabular-nums text-subtle-foreground">{plural(filled, words.noun)}</span>}
      </div>

      {items.length > 0 && (
        <ol className="flex flex-col gap-1.5">
          {items.map((item, index) => (
            <li key={index} className="group/item flex items-start gap-2">
              <span className="mt-2 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[10.5px] font-semibold tabular-nums text-primary-soft-foreground">
                {index + 1}
              </span>
              <AutoTextarea
                ref={(node) => {
                  fields.current[index] = node;
                }}
                minRows={1}
                maxHeight={160}
                value={item}
                aria-label={`${words.itemsLabel} ${index + 1}`}
                placeholder={index === 0 ? itemExample : ""}
                className="min-h-9 py-1.5 text-[13px]"
                onChange={(e) => onChange(items.map((value, i) => (i === index ? e.target.value : value)))}
                onPaste={(e) => {
                  const lines = e.clipboardData.getData("text").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
                  if (lines.length < 2) return;
                  e.preventDefault();
                  const [first, ...rest] = lines;
                  const merged = items.map((value, i) => (i === index ? `${value}${first}` : value));
                  onChange([...merged.slice(0, index + 1), ...rest, ...merged.slice(index + 1)]);
                  setFocusIndex(index + rest.length);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    insertAfter(index);
                  }
                  if (e.key === "Backspace" && !item && items.length > 0) {
                    e.preventDefault();
                    onChange(items.filter((_, i) => i !== index));
                    setFocusIndex(Math.max(0, index - 1));
                  }
                }}
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== index))}
                aria-label={`Retirer ${words.noun[0]} ${index + 1}`}
                className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-md text-subtle-foreground opacity-60 transition hover:bg-danger-soft hover:text-danger-foreground hover:opacity-100 group-focus-within/item:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ol>
      )}

      <button
        type="button"
        onClick={() => insertAfter(items.length - 1)}
        className="inline-flex w-fit items-center gap-1.5 rounded-lg px-1.5 py-1 text-[12.5px] font-semibold text-primary-soft-foreground hover:bg-primary-soft/40"
      >
        <Plus className="size-3.5" /> {words.itemAdd}
      </button>
    </div>
  );
}
