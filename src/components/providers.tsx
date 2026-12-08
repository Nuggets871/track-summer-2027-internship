"use client";

import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";

/**
 * next-themes writes an inline script that sets the mode before the first
 * paint. It only matters in the server HTML. When React builds it in the
 * browser (a navigation between two root layouts, such as the journey and the
 * app), it never runs it and warns about it in the console; marking that copy
 * as data keeps the warning away without changing anything. next-themes puts
 * suppressHydrationWarning on the script, so the two types do not clash.
 */
const THEME_SCRIPT_PROPS = { type: typeof window === "undefined" ? "text/javascript" : "application/json" };

export function Providers({ children }: { children: React.ReactNode }) {
  // The class on <html> is the mode only (`.light` / `.dark`, or the
  // system's); the palette rides alongside as `data-theme`, written by
  // ThemePaletteSync, so the 8 colours work in both modes.
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      scriptProps={THEME_SCRIPT_PROPS}
    >
      <TooltipProvider delayDuration={200}>
        {children}
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  );
}
