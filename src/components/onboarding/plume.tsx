/**
 * Plume, the AI assistant: an ink drop with a feather.
 *
 * Its mood carries what the screen would otherwise have to say in a sentence:
 * asleep while no key is connected, happy when something worked, puzzled when
 * something did not, writing while a document is drafted, hiding its eyes
 * while a password is typed.
 */
export type PlumeMood = "sleep" | "happy" | "puzzled" | "write" | "hide";

const EYES: Record<PlumeMood, React.ReactNode> = {
  sleep: <path d="M40 77q6 5 12 0M68 77q6 5 12 0" fill="none" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" />,
  happy: (
    <>
      <circle cx="46" cy="76" r="6.5" fill="var(--foreground)" />
      <circle cx="74" cy="76" r="6.5" fill="var(--foreground)" />
      <circle cx="48.5" cy="73.5" r="2.2" fill="#fff" />
      <circle cx="76.5" cy="73.5" r="2.2" fill="#fff" />
    </>
  ),
  puzzled: (
    <>
      <circle cx="46" cy="77" r="6" fill="var(--foreground)" />
      <circle cx="74" cy="78" r="4.5" fill="var(--foreground)" />
      <path d="M66 64l14-4" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  write: (
    <>
      <circle cx="47" cy="80" r="5.5" fill="var(--foreground)" />
      <circle cx="73" cy="80" r="5.5" fill="var(--foreground)" />
    </>
  ),
  hide: null,
};

const MOUTH: Record<PlumeMood, React.ReactNode> = {
  sleep: <ellipse cx="60" cy="94" rx="3.5" ry="2.5" fill="var(--foreground)" />,
  happy: <path d="M52 91q8 9 16 0" fill="var(--foreground)" />,
  puzzled: <path d="M52 95q4-4 8 0t8 0" fill="none" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" />,
  write: <path d="M55 93q5 4 10 0" fill="none" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" />,
  hide: <path d="M54 96q6 5 12 0" fill="none" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" />,
};

const ARMS: Record<PlumeMood, React.ReactNode> = {
  sleep: null,
  happy: (
    <>
      <path d="M100 82q16-8 16-28" fill="none" stroke="var(--primary)" strokeWidth="8" strokeLinecap="round" />
      <path d="M20 84q-12 6-14 18" fill="none" stroke="var(--primary)" strokeWidth="8" strokeLinecap="round" />
    </>
  ),
  puzzled: <path d="M100 84q10 0 6-16" fill="none" stroke="var(--primary)" strokeWidth="8" strokeLinecap="round" />,
  write: (
    <>
      <path d="M24 92q-6 14 4 22" fill="none" stroke="var(--primary)" strokeWidth="8" strokeLinecap="round" />
      <path d="M2 128l30-24" stroke="var(--accent-foreground)" strokeWidth="5" strokeLinecap="round" />
      <path d="M2 128l5-1-4-4z" fill="var(--foreground)" />
    </>
  ),
  hide: (
    <>
      <path d="M20 98C22 80 34 72 56 76" fill="none" stroke="var(--primary-shade)" strokeWidth="11" strokeLinecap="round" />
      <path d="M100 98C98 80 86 72 64 76" fill="none" stroke="var(--primary-shade)" strokeWidth="11" strokeLinecap="round" />
    </>
  ),
};

export function Plume({ mood, width = 130 }: { mood: PlumeMood; width?: number }) {
  return (
    <svg viewBox="-10 -14 140 150" width={width} height={Math.round((width * 150) / 140)} aria-hidden="true" style={{ overflow: "visible" }}>
      <ellipse cx="60" cy="128" rx="36" ry="6" fill="rgb(80 20 50 / .14)" />
      <path d="M62 14c-10 4-14 14-10 22 8-10 22-12 32-10-6-8-14-14-22-12z" fill="var(--accent)" />
      <path d="M60 18C72 38 104 52 104 84c0 26-19 42-44 42S16 110 16 84c0-32 32-46 44-66z" fill="var(--primary)" />
      <ellipse cx="60" cy="100" rx="26" ry="18" fill="#fff" opacity=".22" />
      <ellipse cx="40" cy="60" rx="6" ry="11" transform="rotate(28 40 60)" fill="#fff" opacity=".4" />
      <ellipse cx="34" cy="90" rx="7" ry="4" fill="oklch(0.8 0.12 20)" opacity=".7" />
      <ellipse cx="86" cy="90" rx="7" ry="4" fill="oklch(0.8 0.12 20)" opacity=".7" />
      {EYES[mood]}
      {MOUTH[mood]}
      {ARMS[mood]}
    </svg>
  );
}
