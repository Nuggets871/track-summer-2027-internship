import { At, Bubble, Confetti, Folder, InkLines, Sheet, SplitFrame, type FolderTab } from "@/components/onboarding/folder-scene";
import { Plume } from "@/components/onboarding/plume";

/**
 * The signed-out screens share the welcome journey's folder: sign-up shows the
 * promise kept (a finished application), the other screens show the student's
 * folder and Plume reacting to what happens. One object per situation says
 * what the title would otherwise have to explain.
 */

const ALL_DONE: FolderTab[] = ["CV", "IA", "Offre", "Lettre"].map((label) => ({ label, state: "done" }));
const ALMOST: FolderTab[] = ["CV", "IA", "Offre", "Lettre"].map((label, index) => ({ label, state: index < 3 ? "done" : "todo" }));

/** The signed-out frame: folder on the left, form on the right. */
export function AuthFrame({
  scene,
  label = "Ton dossier",
  complete = false,
  confetti = false,
  children,
}: {
  scene: React.ReactNode;
  label?: React.ReactNode;
  /** All four tabs ticked: the finished application of the sign-up promise. */
  complete?: boolean;
  confetti?: boolean;
  children: React.ReactNode;
}) {
  return (
    <SplitFrame
      stage={
        <>
          {confetti ? <Confetti /> : null}
          <Folder tabs={complete ? ALL_DONE : ALMOST} label={label}>
            {scene}
          </Folder>
        </>
      }
    >
      {children}
    </SplitFrame>
  );
}

/** "Already an account? Sign in", under the main button. */
export function SwitchLine({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-center text-sm text-muted-foreground [&_a]:font-bold [&_a]:text-primary">{children}</p>;
}

const BACK_SHEETS = (
  <>
    <Sheet left={70} top={110} rotate={-6} />
    <Sheet left={150} top={100} rotate={4} />
  </>
);

function PlumeAt({ mood, motion, left = 236, top = 84, width = 130 }: { mood: "happy" | "puzzled" | "hide" | "write"; motion: string; left?: number; top?: number; width?: number }) {
  return (
    <At left={left} top={top} className={motion}>
      <Plume mood={mood} width={width} />
    </At>
  );
}

function PaperPlane({ right, top }: { right: number; top: number }) {
  return (
    <div className="onb-plane" style={{ right, top, zIndex: 8 }}>
      <svg width="150" height="110" aria-hidden="true">
        <path d="M2 100C40 96 60 70 80 52" fill="none" stroke="var(--primary-soft-foreground)" strokeWidth="3" strokeDasharray="3 9" strokeLinecap="round" />
        <path d="M78 50l66-44-30 70-12-22z" fill="var(--onb-paper)" stroke="var(--primary-shade)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M102 54l42-48" stroke="var(--primary-shade)" strokeWidth="2" />
      </svg>
    </div>
  );
}

/** Sign-up: the finished application, with the name being typed on the folder. */
export function SignUpScene({ puzzled }: { puzzled: boolean }) {
  return (
    <>
      <Sheet left={170} top={110} rotate={6} />
      <Sheet left={90} top={120} rotate={-5}>
        <span className="onb-hand text-[17px]" style={{ color: "var(--ink)" }}>
          Madame, Monsieur,
        </span>
        <InkLines widths={[92, 86, 94, 60]} start={0.4} step={0.3} />
      </Sheet>
      <At left={-6} top={-64} z={7}>
        <div className="onb-ring onb-pop" style={{ width: 104, height: 104, "--p": 92, "--n": 92 } as React.CSSProperties}>
          <b style={{ fontSize: 26 }} />
        </div>
      </At>
      {puzzled ? (
        <>
          <PlumeAt mood="puzzled" motion="onb-tilt" left={252} top={92} width={120} />
          <Bubble left={280} top={30}>tiens… ?</Bubble>
        </>
      ) : (
        <PlumeAt mood="happy" motion="onb-hop" left={252} top={92} width={120} />
      )}
      <PaperPlane right={-50} top={-30} />
      <span className="onb-hand onb-pop absolute z-[6] text-[30px] text-primary-soft-foreground" style={{ left: 250, top: 0, transform: "rotate(-4deg)", animationDelay: ".6s" }}>
        10 min
      </span>
    </>
  );
}

/** Sign-in: Plume says hello, hides its eyes while the password is typed,
 * and wonders when the pair was refused. */
export function SignInScene({ mood }: { mood: "hello" | "hide" | "puzzled" }) {
  return (
    <>
      {BACK_SHEETS}
      {mood === "hello" && (
        <>
          <PlumeAt mood="happy" motion="onb-hop" />
          <Bubble left={210} top={10}>Re-salut !</Bubble>
        </>
      )}
      {mood === "hide" && (
        <>
          <PlumeAt mood="hide" motion="onb-breathe" />
          <Bubble left={210} top={10}>je regarde pas !</Bubble>
        </>
      )}
      {mood === "puzzled" && (
        <>
          <PlumeAt mood="puzzled" motion="onb-tilt" />
          <Bubble left={250} top={16}>hmm… ?</Bubble>
        </>
      )}
    </>
  );
}

const GOLD = "oklch(0.78 0.14 80)";

function Envelope({ mark, open = false, wings = false }: { mark?: "check" | "cross"; open?: boolean; wings?: boolean }) {
  return (
    <svg width="160" height="110" viewBox="0 -24 160 134" aria-hidden="true" style={{ overflow: "visible" }}>
      {wings ? <path d="M4 30L-30 4L-8 40zM156 30L190 4L168 40z" fill="var(--onb-paper)" stroke="var(--primary-shade)" strokeWidth="2.5" strokeLinejoin="round" /> : null}
      {open ? <path d="M4 40L80 -22L156 40" fill="var(--onb-paper)" stroke="var(--primary-shade)" strokeWidth="3" strokeLinejoin="round" /> : null}
      <rect x="4" y="4" width="152" height="100" rx="10" fill="var(--onb-paper)" stroke="var(--primary-shade)" strokeWidth="3" />
      <path d="M4 104L64 56M156 104L96 56" stroke="var(--border-strong)" strokeWidth="2.5" />
      {open ? null : <path d="M4 6L80 62L156 6" fill="none" stroke="var(--primary-shade)" strokeWidth="3" strokeLinejoin="round" />}
      {mark === "check" ? <path d="M60 52l14 14 28-30" fill="none" stroke="var(--success)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" /> : null}
      {mark === "cross" ? <path d="M64 36l32 32M96 36l-32 32" stroke="var(--danger)" strokeWidth="8" strokeLinecap="round" /> : null}
    </svg>
  );
}

export function ForgotScene() {
  return (
    <>
      {BACK_SHEETS}
      <PlumeAt mood="happy" motion="onb-hop" />
      <At left={70} top={-36} z={7} className="onb-bob">
        <svg width="110" height="52" viewBox="0 0 110 52" aria-hidden="true">
          <circle cx="24" cy="26" r="17" fill="none" stroke={GOLD} strokeWidth="9" />
          <path d="M41 26h60M84 26v16M98 26v11" stroke={GOLD} strokeWidth="9" strokeLinecap="round" />
        </svg>
      </At>
      <Bubble left={250} top={14}>ça arrive !</Bubble>
    </>
  );
}

export function SentScene() {
  return (
    <>
      <Sheet left={170} top={110} rotate={4} />
      <PlumeAt mood="happy" motion="onb-hop" left={30} top={96} width={120} />
      <svg className="absolute z-[5] overflow-visible" style={{ left: 70, top: -10 }} width="200" height="140" aria-hidden="true">
        <path d="M10 130C60 120 110 80 190 10" fill="none" stroke="var(--primary-soft-foreground)" strokeWidth="3" strokeDasharray="3 9" strokeLinecap="round" />
      </svg>
      <div className="onb-plane" style={{ right: -20, top: -70, zIndex: 8 }}>
        <div style={{ transform: "rotate(-12deg) scale(.8)" }}>
          <Envelope wings />
        </div>
      </div>
    </>
  );
}

export function NoMailScene() {
  return (
    <>
      {BACK_SHEETS}
      <PlumeAt mood="puzzled" motion="onb-tilt" left={40} />
      <At left={150} top={-70} z={7} className="onb-tilt">
        <Envelope />
      </At>
      <Bubble left={300} top={0}>et le facteur ?</Bubble>
    </>
  );
}

export function NewPasswordScene() {
  return (
    <>
      {BACK_SHEETS}
      <PlumeAt mood="hide" motion="onb-breathe" />
      <At left={70} top={-74} z={7} className="onb-pop" style={{ transform: "rotate(-8deg)" }}>
        <svg width="96" height="120" viewBox="0 0 96 120" aria-hidden="true">
          <path d="M26 52V30a22 22 0 0 1 44 0" fill="none" stroke="var(--folder-edge)" strokeWidth="10" strokeLinecap="round" transform="translate(0 -16) rotate(-18 70 30)" />
          <rect x="6" y="50" width="84" height="66" rx="14" fill={GOLD} />
          <circle cx="48" cy="78" r="8" fill="var(--foreground)" />
          <path d="M48 82v16" stroke="var(--foreground)" strokeWidth="6" strokeLinecap="round" />
        </svg>
      </At>
      <Bubble left={210} top={10}>je regarde pas !</Bubble>
    </>
  );
}

export function ExpiredScene() {
  return (
    <>
      {BACK_SHEETS}
      <PlumeAt mood="puzzled" motion="onb-tilt" />
      <At left={110} top={-70} z={7} className="onb-tilt">
        <svg width="80" height="118" viewBox="0 0 80 118" aria-hidden="true">
          <path d="M6 6h68M6 112h68" stroke="var(--folder-edge)" strokeWidth="8" strokeLinecap="round" />
          <path d="M14 8c0 30 26 36 26 51S14 80 14 110h52c0-30-26-36-26-51S66 38 66 8z" fill="var(--onb-paper)" stroke="var(--primary-shade)" strokeWidth="3" />
          <path d="M20 108c4-14 14-18 20-20 6 2 16 6 20 20z" fill="var(--accent)" />
        </svg>
      </At>
      <Bubble left={260} top={16}>trop tard…</Bubble>
    </>
  );
}

export function IncompleteScene() {
  return (
    <>
      {BACK_SHEETS}
      <PlumeAt mood="puzzled" motion="onb-tilt" />
      <At left={40} top={-40} z={7} className="onb-pop" style={{ transform: "rotate(-6deg)" }}>
        <svg width="170" height="80" viewBox="0 0 170 80" aria-hidden="true">
          <rect x="4" y="22" width="70" height="36" rx="18" fill="none" stroke="var(--primary)" strokeWidth="10" transform="rotate(-10 39 40)" />
          <rect x="100" y="22" width="66" height="36" rx="18" fill="none" stroke="var(--primary)" strokeWidth="10" transform="rotate(12 133 40)" strokeDasharray="150 40" />
          <path d="M80 18l6-12M90 28l12-6M78 62l-4 12" stroke="var(--accent-foreground)" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </At>
      <Bubble left={220} top={12}>il manque un bout</Bubble>
    </>
  );
}

const DUST = [
  [60, 150, 0],
  [130, 120, 0.8],
  [200, 140, 1.6],
  [90, 110, 2.3],
  [170, 160, 2.9],
];

/** An old folder, dusted off: the account from the single-user version. */
export function ClaimScene() {
  return (
    <>
      <Sheet left={110} top={96} rotate={-3} style={{ background: "oklch(0.95 0.03 80)", filter: "sepia(.35)" }} />
      <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true" className="absolute z-[5]" style={{ left: -6, top: 96 }}>
        <g fill="none" stroke="color-mix(in oklch, var(--folder-edge) 80%, white)" strokeWidth="1.6">
          <path d="M4 4L116 30M4 4L88 88M4 4L30 116" />
          <path d="M38 12q-6 14 -26 22M62 18q-12 26 -44 44M84 24q-20 40 -64 64" />
        </g>
      </svg>
      {DUST.map(([left, top, delay]) => (
        <span
          key={`${left}-${top}`}
          className="onb-zz z-[8] size-1.5 rounded-full"
          style={{ left, top, animationDelay: `${delay}s`, background: "color-mix(in oklch, var(--folder-edge) 70%, white)" }}
        />
      ))}
      <PlumeAt mood="happy" motion="onb-hop" />
      <Bubble left={240} top={14}>te revoilà !</Bubble>
    </>
  );
}

export function VerifiedScene() {
  return (
    <>
      <Sheet left={70} top={110} rotate={-6} />
      <At left={50} top={-60} z={7} className="onb-pop" style={{ transform: "rotate(-6deg)" }}>
        <Envelope mark="check" open />
      </At>
      <PlumeAt mood="happy" motion="onb-hop" />
    </>
  );
}

export function InvalidLinkScene() {
  return (
    <>
      <Sheet left={70} top={110} rotate={-6} />
      <At left={50} top={-60} z={7} className="onb-tilt">
        <Envelope mark="cross" />
      </At>
      <PlumeAt mood="puzzled" motion="onb-tilt" />
      <Bubble left={270} top={16}>hmm… ?</Bubble>
    </>
  );
}
