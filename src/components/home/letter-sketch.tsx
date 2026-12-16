import Link from "next/link";

/**
 * The one profile suggestion still worth a place on the home page: a past
 * letter keeps the student's own voice in the new ones. Drawn as a letter
 * rather than said in a banner; it goes away once a letter is imported.
 */
export function LetterSketch() {
  return (
    <section aria-labelledby="titre-lettre">
      <h2 id="titre-lettre" className="mb-2 text-[17px] font-semibold tracking-[-0.015em]">
        Importe une de tes lettres
      </h2>
      <div className="flex items-center gap-5 lg:block">
        <svg viewBox="0 0 260 132" className="block w-[140px] shrink-0 sm:w-[180px] lg:w-[230px]" aria-hidden>
          <rect x="18" y="16" width="200" height="110" rx="6" className="fill-primary-soft" transform="rotate(-3 118 71)" />
          <rect x="22" y="12" width="200" height="110" rx="6" className="fill-surface" />
          <path d="M30 36h70" className="stroke-display-accent" strokeWidth="2.5" strokeLinecap="round" />
          {[
            [58, 30],
            [78, 34],
            [98, 12],
          ].map(([lineY, end]) => (
            <path
              key={lineY}
              d={`M30 ${lineY}c14-6 22 6 36 0s22-6 36 0 22 6 36 0 20-5 ${end} 0`}
              fill="none"
              className="stroke-border-strong"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
          <path d="M150 106c8-10 14-12 16-6s-6 10 2 6 10-12 14-6 4 8 12 2" fill="none" className="stroke-primary" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="214" cy="112" r="15" className="fill-display-accent" />
          <path d="M232 10c-14 4-22 14-22 28 12-2 22-12 22-28Z" className="fill-success" opacity=".8" />
        </svg>
        <div>
          <p className="mb-3 text-[14px] text-muted-foreground lg:mt-2.5">Plume gardera ta voix.</p>
          <Link
            href="/profile#lettre-reference"
            className="inline-flex h-[38px] items-center rounded-full bg-primary-soft px-4 text-[14px] font-semibold text-primary-soft-foreground transition-colors hover:bg-nav-active"
          >
            Importer
          </Link>
        </div>
      </div>
    </section>
  );
}
