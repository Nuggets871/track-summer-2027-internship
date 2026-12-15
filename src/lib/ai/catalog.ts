/**
 * The AI providers an account can plug its own key into.
 *
 * Every entry speaks the same wire format (OpenAI Chat Completions), so the
 * client in `./providers/openai-compatible.ts` covers them all and a new
 * vendor is one entry here, not a new branch in every prompt. A vendor that
 * ships another shape (Anthropic Messages, Gemini) would need its own client,
 * but its business prompts would stay untouched.
 */

export type AiProviderId = "deepseek" | "mistral" | "opencode-go" | "opencode-zen" | "custom";

export type AiProviderSpec = {
  id: AiProviderId;
  label: string;
  /** Full Chat Completions URL, empty for "custom" (the account provides it). */
  endpoint: string;
  /** Used when the account did not type a model. */
  defaultModel: string;
  /** Suggestions for the model field, in the order that suits this app. */
  models: string[];
  keyPlaceholder: string;
  /** One line under the select, saying what the choice commits to. */
  hint: string;
  helpUrl: string;
  /** A local server needs no key (Ollama, LM Studio). */
  keyOptional?: boolean;
  /** OpenCode Go rejects requests without a session header. */
  sessionHeader?: boolean;
  /** Vendor-only body fields, merged into every request. */
  extraBody?: Record<string, unknown>;
  /**
   * The vendor counts hidden reasoning inside the output cap, so a cap sized
   * for the answer alone stops the model before it writes anything. Calls are
   * raised to this floor.
   */
  minMaxTokens?: number;
};

export const AI_PROVIDERS: Record<AiProviderId, AiProviderSpec> = {
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    endpoint: "https://api.deepseek.com/chat/completions",
    defaultModel: "deepseek-flash",
    models: ["deepseek-flash", "deepseek-chat", "deepseek-reasoner"],
    keyPlaceholder: "sk-...",
    hint: "Le moins cher pour ce que l'app demande : extraction, lettres, CV.",
    helpUrl: "https://platform.deepseek.com/api_keys",
    // Deterministic extraction and drafting: thinking mode only costs tokens
    // and can eat into max_tokens, leaving an empty reply.
    extraBody: { thinking: { type: "disabled" } },
  },
  mistral: {
    id: "mistral",
    label: "Mistral",
    endpoint: "https://api.mistral.ai/v1/chat/completions",
    defaultModel: "mistral-small-latest",
    models: ["mistral-small-latest", "mistral-medium-latest"],
    keyPlaceholder: "clé API Studio",
    hint: "Clé pay-as-you-go de Mistral Studio. Une clé Vibe d'abonnement n'est pas prévue pour un usage hors client Vibe.",
    helpUrl: "https://console.mistral.ai/api-keys",
  },
  "opencode-go": {
    id: "opencode-go",
    label: "OpenCode Go",
    endpoint: "https://opencode.ai/inference/go/openai/v1/chat/completions",
    // One model only: what the Go allowance serves first, quick and cheap,
    // and good enough for extraction and drafting, which is all this app asks
    // of a model. The others the gateway lists are left out on purpose.
    defaultModel: "deepseek-v4.1-flash",
    models: ["deepseek-v4.1-flash"],
    keyPlaceholder: "oc_sk_...",
    hint: "Abonnement OpenCode. Pensé pour des agents de code, accepté ici pour de petits volumes.",
    helpUrl: "https://opencode.ai/docs/console/go/",
    sessionHeader: true,
    // Its models reason before answering, and the reasoning is billed and
    // capped as output. Measured on deepseek-v4.1-flash, a full CV for this
    // app: about 1 650 prompt tokens, 4 230 reasoning tokens, 1 400 of JSON.
    // A cap sized for the JSON alone (2 400) was spent on the reasoning, and
    // the vendor answered 200 with an empty message and finish_reason
    // "length", which the CV screen could only report as "nothing usable".
    // Thinking is left on: turned off, extraction loses the date arithmetic
    // and the skill collection the prompt asks for. The key test is the one
    // call that gets a cap under this floor, and it too was cut at 16 tokens
    // of reasoning; its own cap lives in MAX_TEST_TOKENS. 8 000 still ran
    // out on a two-column CV, two reads in three, the whole cap spent on
    // reasoning: only the tokens used are billed, so the floor is generous.
    minMaxTokens: 16_000,
  },
  "opencode-zen": {
    id: "opencode-zen",
    label: "OpenCode Zen",
    endpoint: "https://opencode.ai/inference/openai/v1/chat/completions",
    defaultModel: "deepseek-v4-pro",
    models: ["deepseek-v4-pro", "glm-5.3", "kimi-k3", "qwen3.7-max"],
    keyPlaceholder: "oc_sk_...",
    hint: "Pay-as-you-go : une seule clé donne accès à plusieurs modèles.",
    helpUrl: "https://opencode.ai/auth",
  },
  custom: {
    id: "custom",
    label: "Autre (compatible OpenAI)",
    endpoint: "",
    defaultModel: "",
    models: [],
    keyPlaceholder: "clé API (vide si aucun)",
    hint: "OpenRouter, Groq, Ollama en local : colle l'URL complète du endpoint Chat Completions.",
    helpUrl: "",
    keyOptional: true,
  },
};

export const AI_PROVIDER_IDS = Object.keys(AI_PROVIDERS) as AiProviderId[];

export function isAiProviderId(value: string): value is AiProviderId {
  return Object.prototype.hasOwnProperty.call(AI_PROVIDERS, value);
}
