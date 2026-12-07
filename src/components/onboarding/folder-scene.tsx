import Link from "next/link";
import { Compass } from "lucide-react";
import "./onboarding.css";

/**
 * The split screen of the journey and the account pages: on the left a stage
 * where the student's application folder fills up, on the right one title and
 * one action. The folder's four tabs are the only progress indicator: no
 * other step counter, no recap line.
 */

export type TabState = "done" | "current" | "todo";
export type FolderTab = { label: string; state: TabState };

export function SplitFrame({
  stage,
  corner,
  children,
}: {
  stage: React.ReactNode;
  /** Top right of the screen, over the stage on a phone: "Plus tard". */
  corner?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="onb relative grid min-h-dvh grid-rows-[340px_auto] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-1">
      <div className="onb-stage lg:min-h-dvh">
        <Link href="/" className="absolute left-4 top-5 z-10 flex items-center gap-2 lg:left-7">
          <span className="flex size-8 items-center justify-center rounded-[11px] bg-primary text-primary-foreground">
            <Compass className="size-[18px]" />
          </span>
          <span className="text-[15px] font-bold tracking-tight">Stage Copilot</span>
        </Link>
        {stage}
      </div>
      {corner ? <div className="absolute right-4 top-4 z-10 lg:right-7">{corner}</div> : null}
      <section className="flex flex-col justify-center px-5 pb-12 pt-8 lg:px-16 lg:py-18">
        <div className="onb-panel-in w-full max-w-[440px]">{children}</div>
      </section>
    </div>
  );
}

/** The panel's one title. */
export function FrameTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="mb-8 text-[32px] font-extrabold leading-[1.02] tracking-[-0.035em] lg:text-[46px]">{children}</h1>;
}

/** At most one line under the title, when the title alone would leave a doubt. */
export function FrameLead({ children }: { children: React.ReactNode }) {
  return <p className="-mt-4 mb-7 text-[17px] leading-relaxed text-muted-foreground">{children}</p>;
}

export function Folder({
  tabs,
  label,
  style,
  children,
}: {
  tabs: FolderTab[];
  label: React.ReactNode;
  /** Replaces the screen-size scale, for a folder drawn small in a card. */
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  return (
    <div className="onb-scene" style={style}>
      <div className="onb-folder-back" />
      {tabs.map((tab, index) => (
        <span
          key={tab.label}
          className={`onb-tab ${tab.state === "done" ? "onb-done" : tab.state === "current" ? "onb-current" : ""}`}
          style={{ left: 44 + index * 84 }}
        >
          {tab.state === "done" ? "✓" : index + 1} {tab.label}
        </span>
      ))}
      {children}
      <div className="onb-folder-front">
        <span className="onb-hand onb-folder-label">{label}</span>
        <span className="onb-hand text-lg" style={{ color: "color-mix(in oklch, var(--primary-soft-foreground) 70%, transparent)" }}>
          stage 2027
        </span>
      </div>
    </div>
  );
}

/** Absolutely placed inside the 420 by 400 scene. */
export function At({
  left,
  top,
  right,
  z = 6,
  className,
  style,
  children,
}: {
  left?: number;
  top: number;
  right?: number;
  z?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <div className={className} style={{ position: "absolute", left, right, top, zIndex: z, ...style }}>
      {children}
    </div>
  );
}

const BLANK_LINES = (
  <>
    <span className="onb-line onb-title" />
    <span className="onb-line" style={{ width: "40%" }} />
    <span className="onb-line" style={{ marginTop: 10, width: "92%" }} />
    <span className="onb-line" style={{ width: "84%" }} />
    <span className="onb-line" style={{ width: "88%" }} />
    <span className="onb-line" style={{ marginTop: 10, width: "70%" }} />
    <span className="onb-line" style={{ width: "90%" }} />
    <span className="onb-line" style={{ width: "76%" }} />
  </>
);

/** A sheet of paper in the folder, blank lines unless given something to show. */
export function Sheet({
  left,
  top,
  rotate = 0,
  z = 3,
  className = "",
  style,
  children,
}: {
  left: number;
  top: number;
  rotate?: number;
  z?: number;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  return (
    <div className={`onb-sheet ${className}`} style={{ left, top, zIndex: z, transform: `rotate(${rotate}deg)`, ...style }}>
      {children ?? BLANK_LINES}
    </div>
  );
}

export function Bubble({ left, top, children }: { left: number; top: number; children: React.ReactNode }) {
  return (
    <span className="onb-bubble onb-hand" style={{ left, top }}>
      {children}
    </span>
  );
}

/** Handwritten lines appearing one after the other, as if being written. */
export function InkLines({ widths, start = 0.3, step = 0.5 }: { widths: number[]; start?: number; step?: number }) {
  return (
    <>
      {widths.map((width, index) => (
        <span key={index} className="onb-line onb-ink" style={{ width: `${width}%`, animationDelay: `${start + index * step}s` }} />
      ))}
    </>
  );
}

const CONFETTI_COLORS = ["var(--primary)", "var(--accent)", "var(--success)", "oklch(0.7 0.15 250)", "var(--folder-edge)"];
/** Fixed positions, so the server and the browser draw the same confetti. */
const CONFETTI = Array.from({ length: 26 }, (_, index) => ({
  left: (index * 37 + 11) % 97,
  color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  delay: ((index * 0.61) % 3.2).toFixed(2),
  duration: (2.6 + ((index * 0.37) % 1.6)).toFixed(2),
  width: [8, 10, 12][index % 3],
}));

export function Confetti() {
  return (
    <>
      {CONFETTI.map((piece, index) => (
        <span
          key={index}
          className="onb-confetti"
          style={{ left: `${piece.left}%`, background: piece.color, animationDelay: `-${piece.delay}s`, animationDuration: `${piece.duration}s`, width: piece.width }}
        />
      ))}
    </>
  );
}

/** The four tabs of the journey for a given state of its steps. */
export function journeyTabs(done: boolean[], current: number | null): FolderTab[] {
  return ["CV", "IA", "Offre", "Lettre"].map((label, index) => ({
    label,
    state: done[index] ? "done" : index === current ? "current" : "todo",
  }));
}
