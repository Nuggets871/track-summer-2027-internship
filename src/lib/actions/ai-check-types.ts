import type { AI_PROVIDERS } from "@/lib/ai/catalog";

/**
 * The types the AI screens share with their server actions.
 *
 * A file of types only, with no "use server" and no import of its own: a
 * client component that imported a type from ai-settings.ts pulled the whole
 * action module (and next/headers behind it) into the browser bundle. Types
 * erased at build time and a server boundary do not mix.
 */

/**
 * What a key test answered, in words.
 *
 * A shared type, not a server action: the two actions that run the test (one
 * for the saved key, one for a draft) and the screens that show it all need
 * it, and importing one action from another would export it twice.
 */
export type AiCheck =
  /** The vendor answered: the key works. */
  | { ok: true; message: string }
  /** The vendor refused, or never answered: a short name and the sentence
   * that says what to fix. */
  | { ok: false; title: string; detail: string };

/** The AI settings of the signed-in account, as its card reads them. */
export type AiStatus = {
  configured: boolean;
  masked: string | null;
  /** Where the key in use comes from: the account, the instance, or nowhere. */
  source: "database" | "env" | "none";
  provider: keyof typeof AI_PROVIDERS;
  providerLabel: string;
  model: string;
  baseUrl: string;
  missing: "key" | "endpoint" | "model" | null;
};
