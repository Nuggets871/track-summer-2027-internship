"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * The figures of a forest scene are links drawn inside its SVG markup, out of
 * reach of <Link>. A plain click on one is turned into a client-side
 * navigation; a click with a modifier (new tab, new window) is left to the
 * browser.
 */
export function SceneLinks({ className, dir, children }: { className?: string; dir?: "ltr" | "rtl"; children: ReactNode }) {
  const router = useRouter();
  return (
    <div
      className={className}
      dir={dir}
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = (event.target as Element).closest?.("a.forest-stage");
        const href = link?.getAttribute("href");
        if (!href) return;
        event.preventDefault();
        router.push(href);
      }}
    >
      {children}
    </div>
  );
}
