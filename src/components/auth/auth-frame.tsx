import Link from "next/link";
import { Compass } from "lucide-react";
import { nextPath } from "@/lib/safe-return-path";

/**
 * The signed-out frame. One narrow column, one promise, one form: nothing to
 * distract from getting back to the search.
 */
export function AuthFrame({ children, suite = null }: { children: React.ReactNode; suite?: string | string[] | null }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-[380px]">
        <Link href={nextPath(suite)} className="mb-8 flex items-center justify-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Compass className="size-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">Stage Copilot</span>
        </Link>
        {children}
      </div>
    </main>
  );
}
