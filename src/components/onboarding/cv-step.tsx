"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { applyCvToProfile, enrichCvWithAI, uploadAndParseCv, type CvParsePreview } from "@/lib/actions/profile";
import { saveQuickProfile } from "@/lib/actions/onboarding";
import { mergeParsedCvData } from "@/lib/cv-parsed-data";
import { At, FrameLead, FrameTitle, Sheet, type FolderTab } from "@/components/onboarding/folder-scene";
import { JourneyFrame } from "@/components/onboarding/journey-frame";

const ACCEPT = ".pdf,.docx,.doc,.txt";

type Phase = "drop" | "reading" | "review" | "noCv";

/** A floating chip on the stage, popping in after `delay` seconds. */
function StageChip({ text, left, top, delay, tone = "primary" }: { text: string; left: number; top: number; delay: number; tone?: "primary" | "success" }) {
  return (
    <span
      className={`onb-pop absolute z-[7] inline-flex items-center rounded-full px-3 py-1.5 text-[13px] font-semibold shadow-[0_8px_20px_-10px_var(--onb-shadow)] ${
        tone === "success" ? "bg-success-soft text-success-foreground" : "bg-surface text-primary-soft-foreground"
      }`}
      style={{ left, top, animationDelay: `${delay}s` }}
    >
      {text}
    </span>
  );
}

function DropScene({ dragging }: { dragging: boolean }) {
  return (
    <>
      <svg className="absolute z-[3]" style={{ left: 120, top: 126 }} width="180" height="232" aria-hidden="true">
        <rect
          x="2"
          y="2"
          width="176"
          height="228"
          rx="12"
          fill={dragging ? "color-mix(in oklch, var(--primary) 18%, transparent)" : "color-mix(in oklch, var(--surface) 55%, transparent)"}
          stroke="var(--primary)"
          strokeWidth="3"
          strokeDasharray="10 10"
          className="onb-ants"
        />
      </svg>
      <At left={318} top={-128} className="onb-bob onb-drag-hint">
        <Sheet left={0} top={0} z={6} style={{ position: "relative", width: 132, height: 170, padding: "14px 12px", gap: 6 }} />
        <span className="absolute -right-2.5 bottom-4 z-[7] rounded-lg bg-primary px-2 py-0.5 text-[11px] font-extrabold text-primary-foreground">PDF</span>
      </At>
      <svg className="onb-drag-hint absolute z-[6] overflow-visible" style={{ left: 190, top: -40 }} width="100" height="150" aria-hidden="true">
        <path d="M124 -14C46 14 12 80 26 156" fill="none" stroke="var(--primary-soft-foreground)" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 8" />
        <path d="M16 146l10 12 10-12" fill="none" stroke="var(--primary-soft-foreground)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="onb-hand onb-drag-hint absolute z-[6] text-[30px] text-primary-soft-foreground" style={{ left: 40, top: 10, transform: "rotate(-6deg)" }}>
        glisse-le ici
      </span>
    </>
  );
}

function ReadingScene() {
  return (
    <Sheet left={122} top={62} style={{ paddingTop: 56 }}>
      <span className="onb-line onb-title" />
      <span className="onb-line" style={{ width: "40%" }} />
      <span className="onb-line" style={{ marginTop: 10, width: "92%" }} />
      <span className="onb-line" style={{ width: "84%" }} />
      <span className="onb-line" style={{ width: "88%" }} />
      <span className="onb-line" style={{ marginTop: 10, width: "70%" }} />
      <span className="onb-line" style={{ width: "90%" }} />
      <span className="onb-scan" />
    </Sheet>
  );
}

function ReviewScene({ skills }: { skills: string[] }) {
  const spots = [
    { left: 20, top: 136 },
    { left: 54, top: 190 },
    { left: 300, top: 180 },
  ];
  return (
    <>
      <Sheet left={122} top={110} />
      <span
        className="onb-hand onb-pop absolute z-[6] rounded-xl border-[3px] border-success px-3 py-0.5 text-[26px] font-bold text-success"
        style={{ left: 244, top: 106, transform: "rotate(12deg)", animationDelay: ".3s" }}
      >
        lu !
      </span>
      {skills.slice(0, 3).map((skill, index) => (
        <StageChip key={skill} text={skill} {...spots[index]} delay={0.1 * (index + 1)} tone="success" />
      ))}
    </>
  );
}

/** The sheet the student writes on when there is no CV: their words appear on it. */
function NoCvScene({ headline, study, skills }: { headline: string; study: string; skills: string }) {
  return (
    <>
      <Sheet left={84} top={114} rotate={-4} z={6} style={{ height: 210 }}>
        <span className="onb-hand line-clamp-2 text-xl leading-[1.05]" style={{ color: "var(--ink)" }}>
          {headline || "Stage…"}
        </span>
        <span className="onb-line onb-ink" style={{ width: "80%", animationDelay: ".2s" }} />
        <span className="onb-hand mt-1 line-clamp-2 text-[17px] leading-[1.1]" style={{ color: "var(--ink)" }}>
          {study}
        </span>
        <span className="onb-line onb-ink" style={{ width: "64%", animationDelay: ".5s" }} />
        <span className="onb-hand mt-1 line-clamp-2 text-[17px] leading-[1.1]" style={{ color: "var(--ink)" }}>
          {skills}
          <span className="onb-caret" />
        </span>
      </Sheet>
      <Sheet left={170} top={110} rotate={3} />
    </>
  );
}

/** An inline blank of the "no CV" sentence. */
function Blank({ value, onChange, placeholder, label, width }: { value: string; onChange: (value: string) => void; placeholder: string; label: string; width: string }) {
  return (
    <input
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="mx-1 border-0 border-b-[3px] border-primary bg-transparent px-1 pb-0.5 font-bold text-primary-soft-foreground outline-none placeholder:font-medium placeholder:text-subtle-foreground focus:border-primary-hover"
      style={{ width }}
    />
  );
}

export function CvStep({ tabs, label }: { tabs: FolderTab[]; label: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("drop");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<CvParsePreview | null>(null);
  const [headline, setHeadline] = useState("");
  const [study, setStudy] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [pending, startTransition] = useTransition();
  const [enriching, setEnriching] = useState(false);

  const fillReview = (detected: CvParsePreview["detected"]) => {
    setHeadline(detected?.headline ?? "");
    setStudy([detected?.educationLevel, detected?.fieldOfStudy].filter(Boolean).join(" "));
    setSkills(detected?.skills ?? []);
  };

  const read = (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setPhase("reading");
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const result = await uploadAndParseCv(formData);
        setPreview(result);
        fillReview(result.detected);
        setPhase("review");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Impossible de lire ce fichier");
        setPhase("drop");
      }
    });
  };

  const enrich = async () => {
    if (!preview) return;
    setEnriching(true);
    try {
      const detected = mergeParsedCvData(preview.detected, await enrichCvWithAI(preview.rawText));
      setPreview({ ...preview, detected, source: "ai", problem: null });
      fillReview(detected);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "La lecture par IA a échoué");
    } finally {
      setEnriching(false);
    }
  };

  const confirm = () => {
    if (!preview) return;
    const detected = preview.detected;
    startTransition(async () => {
      await applyCvToProfile({
        documentId: preview.documentId,
        rawText: preview.rawText,
        firstName: detected?.firstName ?? null,
        lastName: detected?.lastName ?? null,
        phone: detected?.phone ?? null,
        location: detected?.location ?? null,
        headline: headline.trim() || null,
        summary: detected?.summary ?? null,
        educationLevel: detected?.educationLevel ?? null,
        // The line the student corrected wins over the two detected parts.
        fieldOfStudy: study.trim() && study.trim() !== [detected?.educationLevel, detected?.fieldOfStudy].filter(Boolean).join(" ") ? study.trim() : (detected?.fieldOfStudy ?? null),
        graduationYear: detected?.graduationYear ?? null,
        yearsOfExperience: detected?.yearsOfExperience ?? null,
        skills,
        languages: detected?.languages ?? [],
        experiences: detected?.experiences ?? [],
        educationHistory: detected?.educationHistory ?? [],
        projects: detected?.projects ?? [],
      });
      router.push("/bienvenue");
    });
  };

  const saveWithoutCv = () => {
    startTransition(async () => {
      const result = await saveQuickProfile({
        headline,
        fieldOfStudy: study,
        skills: skillsText.split(/[,;]| et /).map((skill) => skill.trim()),
      });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      router.push("/bienvenue");
    });
  };

  const addSkill = () => {
    const skill = newSkill.trim();
    if (skill && !skills.some((existing) => existing.toLowerCase() === skill.toLowerCase())) setSkills([...skills, skill]);
    setNewSkill("");
  };

  const experiences = preview?.detected?.experiences ?? [];
  const projects = preview?.detected?.projects ?? [];
  const pastWork = [
    experiences[0] ? `${experiences[0].title}${experiences[0].company ? ` chez ${experiences[0].company}` : ""}` : null,
    experiences.length > 1 ? `${experiences.length - 1} autre${experiences.length > 2 ? "s" : ""} expérience${experiences.length > 2 ? "s" : ""}` : null,
    projects.length ? `${projects.length} projet${projects.length > 1 ? "s" : ""}` : null,
  ].filter(Boolean);

  const scene =
    phase === "drop" ? (
      <DropScene dragging={dragging} />
    ) : phase === "reading" ? (
      <ReadingScene />
    ) : phase === "review" ? (
      <ReviewScene skills={skills} />
    ) : (
      <NoCvScene headline={headline} study={study} skills={skillsText} />
    );

  return (
    <div
      onDragOver={(event) => {
        if (phase !== "drop") return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        if (phase !== "drop") return;
        event.preventDefault();
        setDragging(false);
        read(event.dataTransfer.files?.[0]);
      }}
    >
      <JourneyFrame tabs={tabs} label={label} scene={scene}>
        <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(event) => read(event.target.files?.[0])} />

        {phase === "drop" && (
          <>
            <FrameTitle>
              On commence
              <br />
              par ton CV.
            </FrameTitle>
            <div className="flex flex-wrap items-center gap-5">
              <Button size="lg" onClick={() => inputRef.current?.click()}>
                Choisir mon CV
              </Button>
              <button type="button" className="text-sm font-semibold text-primary" onClick={() => setPhase("noCv")}>
                Je n&apos;ai pas de CV
              </button>
            </div>
          </>
        )}

        {phase === "reading" && (
          <>
            <FrameTitle>Je lis…</FrameTitle>
            <FrameLead>{fileName}</FrameLead>
            <p className="flex items-center gap-3 text-base font-semibold">
              <Loader2 className="size-6 animate-spin text-primary" /> Formation, expériences, compétences
            </p>
          </>
        )}

        {phase === "review" && (
          <>
            <FrameTitle>C&apos;est bien toi ?</FrameTitle>
            <div className="onb-stagger flex flex-col gap-5">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-subtle-foreground">Tu cherches</span>
                <input
                  value={headline}
                  onChange={(event) => setHeadline(event.target.value)}
                  placeholder="Stage data analyst, 6 mois"
                  className="w-full border-0 border-b-2 border-dotted border-border-strong bg-transparent pb-1 text-lg font-bold outline-none focus:border-solid focus:border-primary"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-subtle-foreground">Tu étudies</span>
                <input
                  value={study}
                  onChange={(event) => setStudy(event.target.value)}
                  placeholder="Master 1 Informatique"
                  className="w-full border-0 border-b-2 border-dotted border-border-strong bg-transparent pb-1 text-lg font-bold outline-none focus:border-solid focus:border-primary"
                />
              </label>
              <div>
                <span className="mb-2 block text-[13px] font-semibold text-subtle-foreground">Tu sais faire</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {skills.map((skill) => (
                    <span key={skill} className="inline-flex items-center gap-1 rounded-full bg-primary-soft py-1.5 pl-3 pr-1.5 text-[13px] font-semibold text-primary-soft-foreground">
                      {skill}
                      <button type="button" aria-label={`Retirer ${skill}`} onClick={() => setSkills(skills.filter((existing) => existing !== skill))} className="rounded-full p-0.5 hover:bg-primary/15">
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    aria-label="Ajouter une compétence"
                    value={newSkill}
                    onChange={(event) => setNewSkill(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === ",") {
                        event.preventDefault();
                        addSkill();
                      }
                    }}
                    onBlur={addSkill}
                    placeholder="+ ajouter"
                    className="w-28 rounded-full border-2 border-dashed border-border-strong bg-transparent px-2.5 py-1 text-[13px] outline-none focus:border-primary"
                  />
                </div>
              </div>
              {pastWork.length > 0 && (
                <div>
                  <span className="mb-1.5 block text-[13px] font-semibold text-subtle-foreground">Tu as fait</span>
                  <span className="text-[15px] font-semibold">{pastWork.join(", ")}</span>
                </div>
              )}
            </div>
            {preview?.problem && preview.aiConfigured && (
              <button type="button" onClick={enrich} disabled={enriching} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                {enriching ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                Demander à Plume de relire
              </button>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Button size="lg" onClick={confirm} disabled={pending || !headline.trim() && skills.length === 0}>
                {pending ? <Loader2 className="animate-spin" /> : <Check />}
                Oui, c&apos;est moi
              </Button>
              <button type="button" className="text-sm font-semibold text-primary" onClick={() => setPhase("drop")}>
                Changer de CV
              </button>
            </div>
          </>
        )}

        {phase === "noCv" && (
          <>
            <FrameTitle>
              Dis-nous tout,
              <br />
              en une phrase.
            </FrameTitle>
            <p className="text-[21px] font-medium leading-[2.3] tracking-[-0.01em]">
              Je cherche un
              <Blank label="Ce que tu cherches" value={headline} onChange={setHeadline} placeholder="stage développeur web" width="13em" />, j&apos;étudie en
              <Blank label="Tes études" value={study} onChange={setStudy} placeholder="Bac +3 informatique" width="11em" /> et je maîtrise
              <Blank label="Tes compétences, séparées par des virgules" value={skillsText} onChange={setSkillsText} placeholder="JavaScript, React" width="12em" />.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-5">
              <Button size="lg" onClick={saveWithoutCv} disabled={pending || !headline.trim() || !skillsText.trim()}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                C&apos;est moi
              </Button>
              <button type="button" className="text-sm font-semibold text-primary" onClick={() => setPhase("drop")}>
                Finalement, j&apos;ai un CV
              </button>
            </div>
          </>
        )}
      </JourneyFrame>
    </div>
  );
}
