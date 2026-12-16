import { isAiProviderId } from "@/lib/ai/catalog";
import { testDraftAiConfig } from "@/lib/ai/provider";
import type { AiCheck } from "@/lib/actions/ai-check-types";

/**
 * Checks a key that has nothing to do with the account signed in.
 *
 * The settings card tests the fields on screen, saved or not, before writing
 * anything. The key travels over the
 * app's own connection, is tried with the same call the real prompts make, and
 * is never stored here.
 *
 * It is reached from the browser through src/app/api/ai/probe/route.ts, which
 * does the session check: a route handler imports cleanly on the client side,
 * and an end-to-end test can call it the way the settings page does.
 */
export async function checkAiKey(raw: { provider: string; apiKey?: string; model?: string; baseUrl?: string }): Promise<AiCheck> {
  const provider = typeof raw?.provider === "string" && isAiProviderId(raw.provider) ? raw.provider : null;
  if (!provider) return { ok: false, title: "Fournisseur inconnu", detail: "Choisis un fournisseur dans la liste." };

  const apiKey = typeof raw.apiKey === "string" ? raw.apiKey.trim() : "";
  const model = typeof raw.model === "string" ? raw.model.trim() : "";
  const baseUrl = typeof raw.baseUrl === "string" ? raw.baseUrl.trim() : "";
  // Empty on purpose for a provider that does not use them: resolveAiConfig
  // applies the vendor's default model and endpoint.
  if (provider === "custom" && !/^https?:\/\/\S+$/i.test(baseUrl)) {
    return { ok: false, title: "Adresse invalide", detail: "L'URL doit commencer par http:// ou https://, et finir par /chat/completions." };
  }

  const result = await testDraftAiConfig({ aiProvider: provider, aiApiKey: apiKey || null, aiModel: model || null, aiBaseUrl: baseUrl || null });
  return result.ok ? { ok: true, message: result.message } : { ok: false, title: result.title, detail: result.detail };
}
