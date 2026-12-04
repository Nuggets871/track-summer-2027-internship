import { NextResponse } from "next/server";
import { requireUserForAction, UnauthenticatedError } from "@/lib/auth/dal";
import { checkAiKey } from "@/lib/ai/check-key";

/**
 * "Does this key work?", asked by the two screens that take one.
 *
 * POST { provider, apiKey?, model?, baseUrl? } -> { ok, message } or
 * { ok: false, title, detail }. The key comes from the form, is tried against
 * the vendor with a tiny completion, and is never written: saving is the
 * separate job of saveAiConfig, called once this answered yes.
 *
 * A route handler rather than a server action (see src/lib/ai/check-key.ts),
 * so it checks the session itself: requireUserForAction throws for a signed-out
 * caller, and the answer is a 401 rather than a page redirect.
 */
export async function POST(request: Request) {
  try {
    await requireUserForAction();
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return NextResponse.json({ ok: false, error: "Connectez-vous pour tester une clé." }, { status: 401 });
    }
    throw error;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Demande invalide." }, { status: 400 });
  }

  const result = await checkAiKey((body ?? {}) as { provider: string; apiKey?: string; model?: string; baseUrl?: string });
  // A refusal is an ordinary answer, not a server error: the screen shows it.
  return NextResponse.json(result);
}
