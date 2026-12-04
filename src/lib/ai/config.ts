import { prisma } from "@/lib/prisma";
import { currentRequestUser } from "@/lib/auth/request-user";
import { getSessionUser } from "@/lib/auth/session";
import { AI_PROVIDERS, isAiProviderId, type AiProviderSpec } from "@/lib/ai/catalog";

/**
 * What one account's AI settings resolve to.
 *
 * Kept as a pure function so the rules (which provider, which model, when a
 * key is optional) are testable without a database, and read from exactly one
 * place: the account's own `Setting` row. The old builds read a legacy
 * `singleton` row that belonged to no account, which is why a saved key never
 * showed up.
 */
export type AiCredentialRow = {
  aiProvider: string | null;
  aiApiKey: string | null;
  aiModel: string | null;
  aiBaseUrl: string | null;
  /** Read only for accounts created before the multi-provider switch. */
  deepseekApiKey?: string | null;
};

export type AiConfig = {
  spec: AiProviderSpec;
  endpoint: string;
  model: string;
  apiKey: string | null;
  /** Everything needed for a call is present. */
  ready: boolean;
  /** Why it is not ready, in words the settings screen can show. */
  missing: "key" | "endpoint" | "model" | null;
};

const HTTP_URL = /^https?:\/\/\S+$/i;

export function resolveAiConfig(
  row: AiCredentialRow | null | undefined,
  env: { DEEPSEEK_API_KEY?: string } = {},
): AiConfig {
  const requested = row?.aiProvider ?? "deepseek";
  const id = isAiProviderId(requested) ? requested : "deepseek";
  const spec = AI_PROVIDERS[id];

  const stored = row?.aiApiKey?.trim() || (id === "deepseek" ? row?.deepseekApiKey?.trim() : "") || "";
  const apiKey = stored || (id === "deepseek" ? env.DEEPSEEK_API_KEY?.trim() || null : null);

  const endpoint = (id === "custom" ? row?.aiBaseUrl?.trim() : spec.endpoint) || "";
  const model = row?.aiModel?.trim() || spec.defaultModel;

  const missing: AiConfig["missing"] = !endpoint || !HTTP_URL.test(endpoint)
    ? "endpoint"
    : !model
      ? "model"
      : !apiKey && !spec.keyOptional
        ? "key"
        : null;

  return { spec, endpoint, model, apiKey, ready: missing === null, missing };
}

/**
 * The account acting on this request: the one bound by the MCP endpoint, or
 * the one behind the session cookie. Never throws, so `aiChat` can keep its
 * "returns null instead of failing" promise.
 */
async function currentUserId(): Promise<string | null> {
  const bound = currentRequestUser();
  if (bound) return bound.id;
  const user = await getSessionUser();
  return user?.id ?? null;
}

export async function getAiConfig(): Promise<AiConfig> {
  const userId = await currentUserId();
  if (!userId) return resolveAiConfig(null, { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY });

  const row = await prisma.setting.findUnique({ where: { userId } });
  // The env key is an instance-level fallback, for a personal deployment that
  // would rather not paste its key per account.
  return resolveAiConfig(row, { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY });
}
