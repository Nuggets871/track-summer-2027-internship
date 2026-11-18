import Link from "next/link";
import { Compass } from "lucide-react";

/**
 * The signed-out frame. One narrow column, one promise, one form: nothing to
 * distract from getting back to the search.
 */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-[380px]">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2">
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
