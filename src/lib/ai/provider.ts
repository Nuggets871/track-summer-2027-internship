import { callChatCompletions, checkKey } from "@/lib/ai/providers/openai-compatible";
import { resolveAiConfig, getAiConfig, type AiCredentialRow, type AiConfig } from "@/lib/ai/config";
import type { AiProvider, ChatMessage, AiCallOptions } from "@/lib/ai/types";
import type { AiCheck } from "@/lib/actions/ai-check-types";

/**
 * The provider every prompt module talks to.
 *
 * Configuration is read per account (see config.ts): each person brings their
 * own key, and a call is made with that account's provider, model and
 * endpoint. No prompt module knows which vendor is behind it.
 */
const provider: AiProvider = {
  id: "openai-compatible",
  label: "Fournisseur IA",
  isConfigured: async () => (await getAiConfig()).ready,
  chat: async (messages, opts) => {
    const config = await getAiConfig();
    if (!config.ready) return null;
    const reply = await callChatCompletions(config, messages, opts);
    return reply.ok ? reply.text || null : null;
  },
  /** Kept for the interface: tests the key already saved for this account. */
  testConnection: async () => {
    const result = await checkKey(await getAiConfig());
    return result.ok ? { ok: true, message: result.message } : { ok: false, message: `${result.title}. ${result.detail}` };
  },
};

export async function getProvider(): Promise<AiProvider> {
  return provider;
}

export async function isAiConfigured(): Promise<boolean> {
  return (await getAiConfig()).ready;
}

/** Convenience one-shot call used by every prompt module. Never throws. */
export async function aiChat(messages: ChatMessage[], opts?: AiCallOptions): Promise<string | null> {
  return provider.chat(messages, opts);
}

/**
 * Tests a configuration that may not be saved yet, which is what the two
 * screens that ask for a key need: the onboarding flow (nothing is written
 * until the key works) and the settings card (the fields on screen are the
 * ones being tried). Same function as the saved-key test, so a key that
 * passes here is one the real calls accept.
 */
export async function testDraftAiConfig(row: AiCredentialRow): Promise<AiCheck> {
  const config: AiConfig = resolveAiConfig(row, { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY });
  const result = await checkKey(config);
  return result.ok ? { ok: true, message: result.message } : { ok: false, title: result.title, detail: result.detail };
}

export type { ChatMessage, AiCallOptions };
