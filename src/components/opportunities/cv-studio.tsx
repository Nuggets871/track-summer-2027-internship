"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronLeft, Sparkles, Save, FileDown, FileType2, Undo2, AlertTriangle, RefreshCw, Wand2, PencilLine, Eye, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { generateCvForApplication, generateCvFromTemplate, refineCv, restorePreviousCv, saveCvContent, saveCvTemplateContent } from "@/lib/actions/ai-actions";
import { inspectCvStyle } from "@/lib/cv-style";
import { countCvWords, emptyCvContent, type CvContent } from "@/lib/cv-content";
import { CvPreview } from "@/components/opportunities/cv-preview";
import { CvTemplateEditor, countTemplateChanges } from "@/components/opportunities/cv-template-editor";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { TemplateParagraphEdit } from "@/lib/docx-template";

/** The two ways a CV is laid out: by the app, or by the candidate's own Word file. */
type Layout = "app" | "model";
const LAYOUTS = [
  { value: "app", label: "Mise en page de l'app" },
  { value: "model", label: "Mon modèle Word" },
] as const;

/** Languages a generated document can be written in. */
const DOCUMENT_LANGUAGE_LABELS: Record<"FR" | "EN", string> = { FR: "Français", EN: "English" };

const REFINE_ACTIONS = [
  { key: "Rends le CV plus concis pour tenir sur une seule page.", label: "Tenir sur une page" },
  { key: "Réordonne les expériences et projets par pertinence pour cette offre.", label: "Réordonner par pertinence" },
  { key: "Réécris les puces avec des verbes d'action et des résultats concrets.", label: "Verbes d'action" },
  { key: "Mets davantage en avant les compétences demandées par l'offre.", label: "Insister sur les compétences clés" },
  { key: "Rends le style plus sobre et lisible par un logiciel de recrutement (ATS).", label: "Format ATS" },
];

export type StudioCv = {
  content: CvContent;
  language: string | null;
  version: string;
  updatedAt: Date;
} | null;

export function CvStudio({
  applicationId,
  title,
  companyName,
  statusLabel,
  cv,
  aiConfigured,
  defaultLanguage,
  hasCvSource,
  candidateName,
  contactLines,
  linkLines,
  template,
}: {
  applicationId: string;
  title: string;
  companyName: string;
  statusLabel: string;
  cv: StudioCv;
  aiConfigured: boolean;
  /** The account's default, from Paramètres > Documents, for a new document. */
  defaultLanguage: "FR" | "EN";
  hasCvSource: boolean;
  candidateName: string;
  contactLines: string[];
  linkLines: string[];
  /** The Word model: whether the account has one, and this CV written into it. */
  template: { available: boolean; edits: TemplateParagraphEdit[] | null };
}) {
  const [content, setContent] = useState<CvContent>(cv?.content ?? emptyCvContent());
  const [language, setLanguage] = useState<"FR" | "EN">((cv?.language as "FR" | "EN") ?? defaultLanguage);
  const [version, setVersion] = useState<string | null>(cv?.version ?? null);
  const [instruction, setInstruction] = useState("");
  const [editing, setEditing] = useState(false);
  const [aiPending, startAi] = useTransition();
  const [pending, startTransition] = useTransition();
  const [layout, setLayout] = useState<Layout>(template.edits || (template.available && !cv) ? "model" : "app");
  const [templateEdits, setTemplateEdits] = useState<TemplateParagraphEdit[] | null>(template.edits);
  const onModel = layout === "model";

  const warnings = inspectCvStyle(content);
  const wordCount = countCvWords(content);

  const mutate = (fn: (draft: CvContent) => void) =>
    setContent((prev) => {
      const draft = JSON.parse(JSON.stringify(prev)) as CvContent;
      fn(draft);
      return draft;
    });

  const generate = () =>
    startAi(async () => {
      const { cv: generated, usedAi } = await generateCvForApplication(applicationId, language);
      setContent(parseOrEmpty(generated.content));
      setVersion(generated.version);
      toast.success(usedAi ? "CV généré par l'IA" : "CV construit depuis ton profil");
    });

  const adaptModel = () =>
    startAi(async () => {
      try {
        const { edits, changed } = await generateCvFromTemplate(applicationId, language);
        setTemplateEdits(edits);
        toast.success(changed > 0 ? `${changed} ligne${changed > 1 ? "s" : ""} adaptée${changed > 1 ? "s" : ""} à l'offre` : "Ton modèle convient déjà à cette offre");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Erreur");
      }
    });

  const saveModel = () =>
    startTransition(async () => {
      if (!templateEdits) return;
      await saveCvTemplateContent(applicationId, templateEdits);
      toast.success("CV enregistré");
    });

  const downloadModel = () =>
    startTransition(async () => {
      if (!templateEdits) return;
      await saveCvTemplateContent(applicationId, templateEdits);
      const link = document.createElement("a");
      link.href = `/api/cv/${applicationId}/docx?model=1`;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Téléchargement Word lancé");
    });

  const refine = (value: string) => {
    const text = value.trim();
    if (!text) return;
    if (countCvWords(content) === 0) {
      toast.error("Génère d'abord une première version du CV.");
      return;
    }
    if (!aiConfigured) {
      toast.error("Configure une clé DeepSeek dans Paramètres > IA pour utiliser l'IA.");
      return;
    }
    startAi(async () => {
      try {
        const updated = await refineCv(applicationId, text);
        setContent(parseOrEmpty(updated.content));
        setVersion(updated.version);
        setInstruction("");
        toast.success("CV affiné");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Erreur");
      }
    });
  };

  const save = () =>
    startTransition(async () => {
      await saveCvContent(applicationId, content);
      toast.success("CV enregistré");
    });

  const restore = () =>
    startAi(async () => {
      try {
        const updated = await restorePreviousCv(applicationId);
        setContent(parseOrEmpty(updated.content));
        setVersion(updated.version);
        toast.success("Version précédente restaurée");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Aucune version précédente");
      }
    });

  const download = (format: "docx" | "pdf") => {
    if (countCvWords(content) === 0) {
      toast.error("Le CV est vide.");
      return;
    }
    startTransition(async () => {
      await saveCvContent(applicationId, content);
      const link = document.createElement("a");
      link.href = `/api/cv/${applicationId}/${format}`;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Téléchargement ${format.toUpperCase()} lancé`);
    });
  };

  return (
    <div className="flex w-full flex-col gap-7 pb-16">
      <PageHeader
        above={
          <Link href={`/opportunities/${applicationId}`} className="inline-flex w-fit max-w-full items-center gap-0.5 text-[13px] text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4 shrink-0" />
            <span className="truncate">{companyName} · {title}</span>
          </Link>
        }
        title="CV adapté"
        meta={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge>{statusLabel}</Badge>
            {version && <Badge variant="primary">{version}</Badge>}
          </span>
        }
        actions={
          onModel ? (
            <>
              <Button shape="pill" onClick={saveModel} disabled={pending || !templateEdits}>
                <Save /> Enregistrer
              </Button>
              <Button variant="soft" shape="pill" onClick={downloadModel} disabled={pending || !templateEdits}>
                <FileType2 /> Word
              </Button>
            </>
          ) : (
          <>
            <Button shape="pill" onClick={save} disabled={pending}>
              <Save /> Enregistrer
            </Button>
            <Button variant="soft" shape="pill" onClick={() => download("docx")} disabled={pending || wordCount === 0}>
              <FileType2 /> Word
            </Button>
            <Button variant="soft" shape="pill" onClick={() => download("pdf")} disabled={pending || wordCount === 0}>
              <FileDown /> PDF
            </Button>
          </>
          )
        }
      />

      {template.available && <SegmentedControl label="Mise en page du CV" options={LAYOUTS} value={layout} onChange={setLayout} className="self-start" />}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {onModel ? (
          <Card className="flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Ton modèle Word</CardTitle>
                <CardDescription>
                  Seul le texte change : polices, couleurs et colonnes restent celles de ton fichier. Pour un PDF, ouvre le Word et enregistre-le en PDF.
                </CardDescription>
              </div>
              {templateEdits && (
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {countTemplateChanges(templateEdits)} ligne{countTemplateChanges(templateEdits) > 1 ? "s" : ""} modifiée{countTemplateChanges(templateEdits) > 1 ? "s" : ""}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setEditing((e) => !e)}>
                    {editing ? <Eye className="size-3.5" /> : <PencilLine className="size-3.5" />}
                    {editing ? "Aperçu" : "Modifier"}
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3">
              {templateEdits ? (
                <CvTemplateEditor edits={templateEdits} editing={editing} onChange={setTemplateEdits} />
              ) : (
                <div className="rounded-[18px] bg-surface-muted/50 p-6 text-center text-[14px] text-muted-foreground">
                  Lance l&apos;adaptation : l&apos;IA réécrit les lignes de ton CV qui comptent pour cette offre, sans toucher à sa mise en page.
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Ton CV</CardTitle>
              <CardDescription>
                {editing ? "Corrige chaque rubrique, puis enregistre." : "Aperçu du document exporté en Word / PDF."}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap text-xs text-muted-foreground">{wordCount} mot{wordCount > 1 ? "s" : ""}</span>
              <Button size="sm" variant="ghost" onClick={() => setEditing((e) => !e)}>
                {editing ? <Eye className="size-3.5" /> : <PencilLine className="size-3.5" />}
                {editing ? "Aperçu" : "Modifier"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3">
            {wordCount === 0 && !editing && (
              <div className="rounded-[18px] bg-surface-muted/50 p-6 text-center text-[14px] text-muted-foreground">
                Aucun CV pour l&apos;instant. Génère une première version (IA ou profil), puis affine-la ici.
              </div>
            )}
            {editing ? <CvEditor content={content} mutate={mutate} /> : <CvPreview content={content} candidateName={candidateName} contactLines={contactLines} linkLines={linkLines} />}
          </CardContent>
        </Card>
        )}

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader className="flex-col items-start justify-start gap-1">
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-4 text-display-accent" /> Générer
              </CardTitle>
              <CardDescription>
                {onModel
                  ? "Les lignes de ton modèle, réécrites pour cette offre à partir de ton profil."
                  : aiConfigured
                  ? "Ancré sur ton profil, ton CV actuel et cette offre."
                  : "IA non configurée : un CV de base sera construit depuis ton profil."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-muted-foreground">Langue</label>
                <Select value={language} onValueChange={(v) => setLanguage(v as "FR" | "EN")}>
                  <SelectTrigger>
                    <SelectValue>{DOCUMENT_LANGUAGE_LABELS[language]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(DOCUMENT_LANGUAGE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!template.available && (
                <p className="text-[11px] text-subtle-foreground">
                  Tu as un CV Word ? Ajoute-le dans <Link href="/documents" className="underline">Documents</Link> pour garder ta mise en page.
                </p>
              )}
              {!hasCvSource && !onModel && (
                <p className="text-[11px] text-subtle-foreground">
                  Astuce : importe ton CV actuel dans Profil pour que la génération s&apos;appuie sur son contenu réel.
                </p>
              )}
              {onModel ? (
                <Button onClick={adaptModel} disabled={aiPending || !aiConfigured}>
                  <Sparkles className="size-3.5" /> {templateEdits ? "Adapter de nouveau" : "Adapter mon modèle"}
                </Button>
              ) : (
                <Button onClick={generate} disabled={aiPending}>
                  <Sparkles className="size-3.5" /> {wordCount > 0 ? "Régénérer" : "Générer le CV"}
                </Button>
              )}
            </CardContent>
          </Card>

          {!onModel && (
          <Card>
            <CardHeader className="flex-col items-start justify-start gap-1">
              <CardTitle className="flex items-center gap-2">
                <Wand2 className="size-4 text-display-accent" /> Itérer avec l&apos;IA
              </CardTitle>
              <CardDescription>Demande une modification précise, ou pars d&apos;une suggestion.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex gap-2">
                <Input
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && instruction.trim()) {
                      e.preventDefault();
                      refine(instruction);
                    }
                  }}
                  placeholder="Ex : mets en avant mon stage chez X"
                />
                <Button size="sm" onClick={() => refine(instruction)} disabled={aiPending || !instruction.trim()}>
                  Envoyer
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {REFINE_ACTIONS.map((action) => (
                  <Button key={action.key} size="sm" variant="outline" disabled={aiPending} onClick={() => refine(action.key)}>
                    {action.label}
                  </Button>
                ))}
              </div>
              <Button size="sm" variant="ghost" onClick={restore} disabled={aiPending || !version}>
                <Undo2 className="size-3.5" /> Restaurer la version précédente
              </Button>
            </CardContent>
          </Card>
          )}

          {!onModel && warnings.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-warning" /> Contrôle qualité
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {warnings.map((warning) => (
                  <p key={warning.id} className="text-xs text-muted-foreground">
                    <strong className="text-foreground">{warning.label} :</strong> {warning.detail}
                  </p>
                ))}
              </CardContent>
            </Card>
          )}

          {!aiConfigured && (
            <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft/40 p-3 text-sm text-foreground">
              <RefreshCw className="mt-0.5 size-4 shrink-0 text-warning" />
              L&apos;IA n&apos;est pas configurée : tu peux générer un CV depuis ton profil, le modifier et le télécharger.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function parseOrEmpty(raw: string | null): CvContent {
  if (!raw) return emptyCvContent();
  try {
    return JSON.parse(raw) as CvContent;
  } catch {
    return emptyCvContent();
  }
}

function CvEditor({ content, mutate }: { content: CvContent; mutate: (fn: (draft: CvContent) => void) => void }) {
  const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `id-${Math.random().toString(36).slice(2)}`);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Titre / accroche du CV</label>
        <Input value={content.headline ?? ""} onChange={(e) => mutate((d) => { d.headline = e.target.value || null; })} placeholder="Ex : Élève-ingénieur en informatique" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Résumé</label>
        <Textarea rows={3} value={content.summary ?? ""} onChange={(e) => mutate((d) => { d.summary = e.target.value || null; })} placeholder="2-3 phrases spécifiques à cette offre." />
      </div>

      {content.sections.map((section, sectionIndex) => (
        <div key={section.id} className="flex flex-col gap-3 rounded-md border border-border p-3">
          <div className="flex items-end gap-2">
            <div className="flex flex-1 flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">Rubrique</label>
              <Input
                value={section.title}
                onChange={(e) => mutate((d) => { d.sections[sectionIndex].title = e.target.value; })}
                placeholder="Expérience professionnelle"
              />
            </div>
            <Button size="sm" variant="ghost" onClick={() => mutate((d) => { d.sections.splice(sectionIndex, 1); })} aria-label="Supprimer la rubrique">
              <Trash2 className="size-3.5" />
            </Button>
          </div>

          {section.entries.map((entry, entryIndex) => (
            <div key={entry.id} className="flex flex-col gap-2 rounded-md bg-surface-muted/40 p-2.5">
              <div className="flex items-start gap-2">
                <Input
                  value={entry.heading}
                  onChange={(e) => mutate((d) => { d.sections[sectionIndex].entries[entryIndex].heading = e.target.value; })}
                  placeholder="Intitulé (poste · entreprise, diplôme · école, projet)"
                />
                <Button size="sm" variant="ghost" onClick={() => mutate((d) => { d.sections[sectionIndex].entries.splice(entryIndex, 1); })} aria-label="Supprimer l'entrée">
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <Input
                value={entry.meta ?? ""}
                onChange={(e) => mutate((d) => { d.sections[sectionIndex].entries[entryIndex].meta = e.target.value || null; })}
                placeholder="Période et lieu (Ex : Juin 2025 · Paris)"
              />
              <Textarea
                rows={3}
                value={entry.bullets.join("\n")}
                onChange={(e) => mutate((d) => { d.sections[sectionIndex].entries[entryIndex].bullets = e.target.value.split("\n"); })}
                placeholder="Une puce par ligne."
              />
              <Input
                value={entry.tags.join(", ")}
                onChange={(e) => mutate((d) => { d.sections[sectionIndex].entries[entryIndex].tags = e.target.value.split(",").map((tag) => tag.trim()).filter(Boolean); })}
                placeholder="Technologies / compétences, séparées par des virgules"
              />
            </div>
          ))}

          <Button
            size="sm"
            variant="outline"
            onClick={() => mutate((d) => { d.sections[sectionIndex].entries.push({ id: newId(), heading: "", meta: null, bullets: [], tags: [] }); })}
          >
            <Plus className="size-3.5" /> Ajouter une entrée
          </Button>
        </div>
      ))}

      <Button variant="outline" onClick={() => mutate((d) => { d.sections.push({ id: newId(), title: "Nouvelle rubrique", entries: [] }); })}>
        <Plus className="size-3.5" /> Ajouter une rubrique
      </Button>
    </div>
  );
}
