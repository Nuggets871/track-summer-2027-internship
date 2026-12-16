import { randomUUID } from "node:crypto";
import type { ChatMessage } from "@/lib/ai/types";
import type { AiConfig } from "@/lib/ai/config";

/**
 * One Chat Completions call, for every vendor in the catalog.
 *
 * They all speak this shape; what changes per provider (endpoint, model, a
 * session header, a vendor field) lives in catalog.ts, not here. Split from
 * the provider so the settings screen can test a key that has not been
 * saved yet, with exactly the same code the real calls go through.
 */

export type AiFailure =
  /** The vendor answered with an error status: a refused key, an unknown
   * model, no credit left. */
  | "http"
  /** The network never answered, or took longer than the timeout. */
  | "network"
  /** A 200 whose body is not what a Chat Completions endpoint returns, which
   * is usually an endpoint URL pointing at a page rather than at the API. */
  | "shape";

export type AiReply =
  | { ok: true; text: string }
  | {
      ok: false;
      failure: AiFailure;
      status?: number;
      code?: string;
      detail?: string;
      /** The cap was reached before the answer was complete: the reply exists
       * but was cut, and is worthless for JSON. */
      truncated?: boolean;
      /** The vendor answered 200 with a well-formed choice that ended normally
       * and wrote nothing. A working call, with no answer in it. */
      silent?: boolean;
    };

/**
 * How long a call may take, given what it asks for.
 *
 * Twenty seconds is generous for a one-word test and short for a real task: a
 * full CV, a letter or a job extraction can take a few thousand tokens of
 * reasoning before the answer. A real CV on OpenCode Go passed 20 s and was
 * cut off mid-answer, which the screen showed as a failed import.
 */
const TIMEOUT_FLOOR_MS = 20_000;
const TIMEOUT_PER_1K_TOKENS_MS = 15_000;
// A two-column CV once took 102 s of reasoning at the 16 000 token floor.
const MAX_TIMEOUT_MS = 180_000;
const DEFAULT_MAX_TOKENS = 2_048;

/** The cap actually sent: the caller's, never under the provider's floor.
 * A probe (`checkKey`) keeps its own cap: testing a key must not cost what
 * reading a CV costs, and a probe now carries enough to finish `ping`. */
export function effectiveMaxTokens(config: AiConfig, requested?: number, opts: { probe?: boolean } = {}): number {
  const floor = opts.probe ? 0 : config.spec.minMaxTokens ?? 0;
  return Math.max(requested ?? DEFAULT_MAX_TOKENS, floor);
}

function timeoutFor(maxTokens: number): number {
  return Math.min(MAX_TIMEOUT_MS, Math.max(TIMEOUT_FLOOR_MS, Math.ceil(maxTokens / 1_000) * TIMEOUT_PER_1K_TOKENS_MS));
}

/**
 * A test says little on purpose: no drafting, one word back.
 *
 * The cap is what protects the account from a test that turns into a long
 * answer. It is deliberately generous: a reasoning model spends output tokens
 * thinking before writing, and a cap guessed for "one word" was eaten twice,
 * at 8 then at 16 tokens, leaving 200 with an empty message and finish_reason
 * "length". 200 tokens is still a fraction of a cent, and
 * still holds a short reply in full.
 */
export const MAX_TEST_TOKENS = 200;

/**
 * The vendor's own sentence, when there is one, without leaking the body.
 *
 * Two shapes live in the wild for the same thing: OpenAI and DeepSeek nest it
 * under `error.message`, Mistral states it flat (`message`, `type`,
 * `code`). Both are read, because the sentence is what the person needs to
 * see: "API budget exhausted." says more than any wording of ours.
 */
function vendorMessage(data: unknown): { code?: string; detail?: string } {
  const body = (data ?? {}) as { error?: unknown; message?: unknown; code?: unknown; type?: unknown };
  const nested = typeof body.error === "object" && body.error !== null ? (body.error as { message?: unknown; code?: unknown }) : null;
  const sentence = nested ? nested.message : body.message;
  const code = nested?.code ?? body.code ?? body.type;
  return {
    code: typeof code === "string" || typeof code === "number" ? String(code) : undefined,
    detail: typeof sentence === "string" ? sentence.slice(0, 300) : undefined,
  };
}

export async function callChatCompletions(
  config: AiConfig,
  messages: ChatMessage[],
  opts: { jsonMode?: boolean; temperature?: number; maxTokens?: number; bare?: boolean; probe?: boolean } = {},
): Promise<AiReply> {
  const maxTokens = effectiveMaxTokens(config, opts.maxTokens, { probe: opts.probe });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutFor(maxTokens));

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
    // OpenCode's gateway routes a conversation to one upstream through this
    // header and rejects a call that omits it. Our calls are one-shot, so a
    // fresh id per call is enough.
    if (config.spec.sessionHeader) headers["x-opencode-session"] = `ses_${randomUUID().replace(/-/g, "").slice(0, 24)}`;

    const res = await fetch(config.endpoint, {
      method: "POST",
      headers,
      // A bare request carries only the model and the messages: some gateways
      // answer a 402 or a 400 to an optional field they do not like, and a
      // test is worth retrying without them before blaming the account.
      body: JSON.stringify(
        opts.bare
          ? { model: config.model, messages }
          : {
              model: config.model,
              messages,
              temperature: opts.temperature ?? 0.3,
              max_tokens: maxTokens,
              ...(opts.jsonMode ? { response_format: { type: "json_object" } } : {}),
              ...config.spec.extraBody,
            },
      ),
      signal: controller.signal,
    });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const { code, detail } = vendorMessage(data);
      console.error(`AI provider ${config.spec.id} error: ${res.status} ${res.statusText}${detail ? ` · ${detail}` : ""}`);
      return { ok: false, failure: "http", status: res.status, code, detail };
    }

    const data = await res.json().catch(() => null);
    const choice = data?.choices?.[0];
    if (!choice) {
      console.error(`AI provider ${config.spec.id}: reply is not a Chat Completions response`);
      return { ok: false, failure: "shape" };
    }
    // A cut reply is empty when the whole cap went into reasoning, and half a
    // JSON object otherwise; neither is an answer. Saying so here lets the
    // screen explain a too-low max_tokens instead of "the model said nothing".
    if (choice.finish_reason === "length") {
      console.warn(`AI reply truncated (max_tokens=${maxTokens}); raise it if content is missing.`);
      return { ok: false, failure: "shape", truncated: true, detail: choice.message?.content ? undefined : "la réponse s'est arrêtée avant le moindre mot" };
    }
    // Ended normally without a word: the call worked, but there is no answer
    // in it. checkKey reads that as a good key, jsonMode as nothing.
    if (!choice.message?.content) return { ok: false, failure: "shape", silent: true };
    return { ok: true, text: choice.message.content };
  } catch (err) {
    console.error(`AI provider ${config.spec.id} call failed:`, err instanceof Error ? err.message : err);
    return { ok: false, failure: "network" };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * The shared shape vendors document, and how to say it.
 *
 * A clue, not a gate: a vendor may change its key format tomorrow, so a key
 * that does not match is still sent. The regex says only "this cannot be that
 * vendor's key", which is what a truncated paste looks like; a key slightly
 * unlike the documented form gets a warning and the vendor's own answer.
 */
type KeyShape = { pattern: RegExp; min: number; label: string; example: string };

const KEY_SHAPES: Record<string, KeyShape> = {
  deepseek: { pattern: /^sk-[A-Za-z0-9_-]+$/, min: 19, label: "Une clé DeepSeek", example: "sk-…" },
  // Mistral's console hands out plain alphanumeric keys, and has changed their
  // length over time: only an obviously short or decorated paste is refused.
  mistral: { pattern: /^[A-Za-z0-9_-]+$/, min: 20, label: "Une clé Mistral", example: "une vingtaine de caractères, sans espace" },
  "opencode-go": { pattern: /^oc_sk_[A-Za-z0-9_-]+$/, min: 14, label: "Une clé OpenCode", example: "oc_sk_…" },
  "opencode-zen": { pattern: /^oc_sk_[A-Za-z0-9_-]+$/, min: 14, label: "Une clé OpenCode", example: "oc_sk_…" },
};

function shapeVerdict(config: AiConfig): { refuse?: string; warn?: string } {
  const shape = KEY_SHAPES[config.spec.id];
  if (!shape || !config.apiKey) return {};
  // Spaces and line breaks are what a copy from a web page adds; they are
  // never part of a key and the vendor would answer 401 for them.
  if (/\s/.test(config.apiKey)) {
    return { refuse: "La clé contient un espace ou un retour à la ligne, qui ne fait pas partie d'une clé." };
  }
  if (config.apiKey.length < shape.min) {
    return { refuse: `${shape.label} fait ${shape.example}. Celle-ci est trop courte : la copie est probablement incomplète.` };
  }
  if (!shape.pattern.test(config.apiKey)) {
    return {
      warn: `${shape.label} ressemble d'habitude à ${shape.example}. Celle-ci ne s'y attend pas, mais elle est quand même envoyée : c'est ${config.spec.label} qui tranchera.`,
    };
  }
  return {};
}

/**
 * What the settings screen says about a call that failed.
 *
 * A refused key has a handful of causes, and saying which one turns a
 * "ça ne marche pas" into a fix: a 401 is the key itself, a 402 is the
 * balance, a 404 is the model name, a 429 is the quota.
 */
export function explainFailure(config: AiConfig, reply: Extract<AiReply, { ok: false }>): { title: string; detail: string } {
  const label = config.spec.label;
  if (reply.failure === "network") {
    return {
      title: `${label} n'a pas répondu`,
      detail: "Rien n'est arrivé à temps. Vérifie ta connexion, ou que le serveur local écoute bien à cette adresse.",
    };
  }
  if (reply.failure === "shape") {
    return {
      title: reply.truncated ? "Réponse coupée" : "Réponse inattendue",
      detail: reply.truncated
        ? `${label} a atteint la limite de longueur avant la fin de sa réponse${reply.detail ? ` (${reply.detail})` : ""}. `
          + "Ses modèles réfléchissent avant de répondre, et cette réflexion compte dans la limite : réessaie, le budget alloué a été revu."
        : `L'adresse répond, mais pas comme une API Chat Completions. Sur « Autre », l'URL doit finir par /chat/completions.`,
    };
  }

  const status = reply.status ?? 0;
  // The vendor's own sentence, when it has one: it is concrete ("API budget
  // exhausted.", "Invalid model: x"), and repeating it after our summary read
  // like two errors. Our sentence names the cause; this one says it precisely.
  const said = reply.detail ? ` ${label} répond : « ${reply.detail} ».` : "";
  const vendorSaid = reply.detail ?? undefined;

  if (status === 401 || status === 403) {
    return {
      title: "Clé refusée",
      detail: vendorSaid
        ? `${label} ne l'accepte pas : la clé est invalide ou révoquée.${said}`
        : `${label} a rejeté la clé. Vérifie qu'elle est entière et encore active dans la console.`,
    };
  }
  if (status === 402) {
    return {
      title: "Crédit épuisé",
      detail: vendorSaid ?? `La clé est valide : ${label} l'accepte et refuse la dépense, sans dire pourquoi.`,
    };
  }
  // A vendor that answers "invalid model" with a 400 says it in its sentence:
  // the status alone would send the person looking at their key.
  if (status === 400 && vendorSaid && /model/i.test(vendorSaid)) {
    return { title: "Modèle introuvable", detail: `${said.trim()} Vérifie le nom du modèle dans les paramètres.` };
  }
  if (status === 404) {
    return { title: "Modèle introuvable", detail: `« ${config.model} » n'existe pas chez ${label}, ou n'est pas ouvert à ta clé.${said}` };
  }
  if (status === 429) {
    return { title: "Trop de requêtes", detail: `Le compte ${label} est limité en débit ou en quota. Réessaie dans une minute.${said}` };
  }
  if (status >= 500) {
    return { title: `${label} est en difficulté`, detail: `Le fournisseur a répondu ${status}. Ce n'est pas ta clé : réessaie plus tard.${said}` };
  }
  return { title: `Erreur ${status}`, detail: vendorSaid ? `${label} a refusé la requête.${said}` : `${label} a refusé la requête, sans dire pourquoi.` };
}

/** The cheapest possible proof that the key works: a tiny completion, no
 * drafting, a token cap of a few. */
export async function checkKey(
  config: AiConfig,
): Promise<{ ok: false; title: string; detail: string } | { ok: true; message: string }> {
  if (!config.ready) {
    const title =
      config.missing === "key"
        ? "Clé absente"
        : config.missing === "endpoint"
          ? "Adresse invalide"
          : "Modèle absent";
    const detail =
      config.missing === "key"
        ? "Aucune clé pour ce fournisseur. Colle-la, ou choisis-en une autre."
        : config.missing === "endpoint"
          ? "L'URL du endpoint doit commencer par http:// ou https://."
          : "Indique le nom du modèle à appeler.";
    return { ok: false, title, detail };
  }

  const verdict = shapeVerdict(config);
  if (verdict.refuse) return { ok: false, title: "Clé mal formée", detail: verdict.refuse };

  const messages: ChatMessage[] = [{ role: "user", content: "ping" }];
  let reply = await callChatCompletions(config, messages, { temperature: 0, maxTokens: MAX_TEST_TOKENS, probe: true });
  // An optional field (temperature, max_tokens) can be refused by a gateway
  // that would accept the model and the messages alone. One retry, without
  // them, tells a strict gateway apart from an account that cannot pay.
  if (!reply.ok && reply.failure === "http" && (reply.status === 400 || reply.status === 402)) {
    const bare = await callChatCompletions(config, messages, { bare: true });
    if (bare.ok) reply = bare;
    else reply = { ...bare, detail: bare.detail ?? (reply.detail ? `avec max_tokens : ${reply.detail}` : undefined) };
  }
  // A reply cut by the probe's own cap, or a 200 without a Chat Completions
  // body (a proxy's HTML page), keeps its verdict: "cut" is a real failure,
  // and the cap is now wide enough that it no longer means "the model thought
  // first". A reply that ended normally without a word is a working key: some
  // thinking models answer "ping" with an empty message rather than spend
  // tokens on it.
  if (!reply.ok && reply.silent) reply = { ok: true, text: "" };
  if (!reply.ok) {
    const { title, detail } = explainFailure(config, reply);
    return { ok: false, title, detail };
  }
  return {
    ok: true,
    message: `Clé acceptée par ${config.spec.label}, modèle ${config.model}.${verdict.warn ? ` ${verdict.warn}` : ""}`,
  };
}
