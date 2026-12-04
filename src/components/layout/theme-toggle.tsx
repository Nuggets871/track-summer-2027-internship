"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ThemePicker } from "@/components/layout/theme-picker";
import { resolveMode } from "@/lib/theme";

/**
 * The one control in the top bar: a button wearing the current mode's icon,
 * which opens the palette and the light/dark choice.
 */
export function ThemeToggle() {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // next-themes only knows the real theme after client hydration (the server
  // render can't know the user's OS/localStorage preference), so this
  // one-time "has hydration happened" flag is the documented way to avoid a
  // flash of the wrong icon - not state derived from props/other state.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);

  const mode = mounted ? resolveMode(theme) : "system";
  const Icon = mode === "dark" ? Moon : mode === "light" ? Sun : Monitor;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Changer de thème">
          <Icon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[272px]">
        <ThemePicker />
      </PopoverContent>
    </Popover>
  );
}
