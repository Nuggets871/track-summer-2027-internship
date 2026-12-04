import type { AiCheck } from "@/lib/actions/ai-check-types";

/**
 * Asks the server whether a key works, before it is saved anywhere.
 *
 * The browser never calls the vendor itself: the key goes to our own route
 * (src/app/api/ai/probe/route.ts), which makes one tiny completion with it and
 * answers ok, or a reason. Every failure comes back as a sentence, so the
 * screen can always say what is wrong instead of "erreur".
 */
export async function checkAiKey(draft: {
  provider: string;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}): Promise<AiCheck> {
  try {
    const response = await fetch("/api/ai/probe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const data = (await response.json().catch(() => null)) as
      | ({ ok: true; message: string } | { ok: false; title: string; detail: string } | { ok: false; error: string })
      | null;

    if (!data) return { ok: false, title: "Réponse illisible", detail: "Le serveur n'a pas répondu correctement. Réessaie." };
    if (response.status === 401) return { ok: false, title: "Session expirée", detail: "Reconnecte-toi, puis réessaie la clé." };
    if ("error" in data) return { ok: false, title: "Test impossible", detail: data.error };
    return data;
  } catch {
    return { ok: false, title: "Serveur injoignable", detail: "Le test n'a pas pu partir. Vérifie ta connexion et réessaie." };
  }
}
