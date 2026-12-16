"use client";

import { useEffect, useState, useTransition } from "react";
import { useTheme } from "next-themes";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { resolveMode, resolvePalette, THEME_MODES, THEME_PALETTES, DEFAULT_PALETTE } from "@/lib/theme";
import { saveAccountTheme } from "@/lib/actions/theme";
import { iconColor } from "@/lib/theme-icon";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/ui/tooltip";

/**
 * Pushes a palette onto <html> as `data-theme`, next to the `.dark` class that
 * next-themes owns. The stored look is already rendered there by the layouts
 * (see src/lib/data/theme.ts); this is for the moment someone picks a new
 * colour, so the screen changes under their click instead of after a reload.
 */
export function applyPalette(palette: string) {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = resolvePalette(palette);
  }
}

/**
 * The tab icon follows the palette.
 *
 * The layout named the icon URLs with the saved colour in the query
 * (`/icon?v=violet-#7c3aed`), but a browser keeps the tab icon it has cached:
 * fetching the same URL again would change nothing until a hard reload, and a
 * different URL is what makes it fetch and swap. So this rewrites the very
 * `<link>` tags the layout rendered, with `iconColor` from the shared module
 * rather than a second copy of the palette.
 */
function pointTabIconAt(palette: string) {
  // The hex goes in without its '#', which a URL fragment would swallow.
  const version = `${resolvePalette(palette)}-${iconColor(palette).slice(1)}`;
  const wanted: [string, string][] = [
    ["icon", `/icon?v=${version}`],
    ["apple-touch-icon", `/apple-icon?v=${version}`],
  ];
  for (const [rel, url] of wanted) {
    const href = new URL(url, window.location.origin).toString();
    const link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"][type="image/png"]`);
    if (link) link.href = href;
  }
}

/**
 * Two rows: the 8 colours, then the mode.
 *
 * Each swatch is painted in the palette's own primary, in the mode the person
 * is looking at (light or dark), so the choice is made on the real colour
 * rather than on a label. Until hydration next-themes does not know the mode,
 * so the swatches take its pristine light values and settle on the next frame.
 *
 * Picking a colour or a mode also saves it to the account, so the tab icon
 * follows, and the next page load arrives already dressed on any browser.
 */
export function ThemePicker({ className }: { className?: string }) {
  const { theme, systemTheme, setTheme } = useTheme();
  // The palette of the account, as rendered by the server: read once on
  // mount, then tracked here so the choice shows without a round trip.
  const [palette, setPalette] = useState(() =>
    typeof document === "undefined" ? DEFAULT_PALETTE : resolvePalette(document.documentElement.dataset.theme),
  );
  const [mounted, setMounted] = useState(false);
  const [, startTransition] = useTransition();
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time "has hydrated" flag: next-themes cannot know the mode on the server.
  useEffect(() => setMounted(true), []);

  const mode = mounted ? resolveMode(theme) : "light";
  const dark = mounted && (mode === "dark" || (mode === "system" && systemTheme === "dark"));

  const choose = (id: string) => {
    setPalette(id);
    applyPalette(id);
    pointTabIconAt(id);
    // Saved for the next load (and the tab icon route); the screen has already
    // changed, so this must not hold up the paint.
    startTransition(() => {
      void saveAccountTheme({ palette: id, mode: resolveMode(theme) });
    });
  };

  const chooseMode = (next: "light" | "dark" | "system") => {
    setTheme(next);
    startTransition(() => {
      void saveAccountTheme({ palette, mode: next });
    });
  };

  return (
    <div className={cn("flex flex-col gap-3 text-foreground", className)}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-[12px] font-semibold text-muted-foreground">Couleur</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {THEME_PALETTES.map((p) => {
            const active = mounted && p.id === palette;
            return (
              <Hint key={p.id} label={p.mood}>
              <button
                type="button"
                onClick={() => choose(p.id)}
                aria-pressed={active}
                className={cn(
                  "group relative flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2 transition-colors",
                  active
                    ? "border-primary bg-primary-soft/60"
                    : "border-border hover:border-border-strong hover:bg-surface-hover",
                )}
              >
                <span
                  aria-hidden
                  className="flex size-7 items-center justify-center rounded-full ring-1 ring-black/10 ring-inset"
                  style={{
                    background: dark ? p.swatch.dark : p.swatch.light,
                    color: dark ? "oklch(0.18 0.03 350)" : "white",
                  }}
                >
                  {active && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="text-[11px] font-medium leading-none">{p.label}</span>
              </button>
              </Hint>
            );
          })}
        </div>
        <p className="text-[11px] text-subtle-foreground">
          {THEME_PALETTES.find((p) => p.id === palette)?.mood ?? THEME_PALETTES[0].mood}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-[12px] font-semibold text-muted-foreground">Luminosité</legend>
        <div className="flex gap-1.5">
          {THEME_MODES.map((m) => {
            const Icon = m.id === "light" ? Sun : m.id === "dark" ? Moon : Monitor;
            const active = mounted && mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => chooseMode(m.id)}
                aria-pressed={active}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[12px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary-soft text-primary-soft-foreground"
                    : "border-border text-foreground hover:border-border-strong hover:bg-surface-hover",
                )}
              >
                <Icon className="size-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <p className="text-[11px] text-subtle-foreground">L&apos;icône de l&apos;onglet reprend cette couleur.</p>
    </div>
  );
}
