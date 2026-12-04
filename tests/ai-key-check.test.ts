/**
 * "Does this key work?", asked of the vendor without spending anything.
 *
 * The whole point is that the answer is honest and cheap: one tiny completion
 * when the key is good, and a sentence naming the actual cause when it is not
 * (refused key, no credit, unknown model, no network) rather than a generic
 * "échec". fetch is stubbed, so no request leaves the test.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { callChatCompletions, checkKey, explainFailure, MAX_TEST_TOKENS, type AiReply } from "@/lib/ai/providers/openai-compatible";
import { resolveAiConfig, type AiCredentialRow } from "@/lib/ai/config";

const deepseek: AiCredentialRow = { aiProvider: "deepseek", aiApiKey: "sk-" + "a".repeat(32), aiModel: null, aiBaseUrl: null };

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("checkKey", () => {
  it("sends one tiny completion and reports the key as accepted", async () => {
    const calls: { body: Record<string, unknown>; headers: Record<string, string> }[] = [];
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      calls.push({ body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
      return jsonResponse(200, { choices: [{ finish_reason: "stop", message: { content: "ok" } }] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const config = resolveAiConfig(deepseek);
    const result = await checkKey(config);

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Cheap by construction: a one-token answer is enough to prove the key.
    expect(calls[0].body.max_tokens).toBe(MAX_TEST_TOKENS);
    expect(calls[0].body.stream).toBeUndefined();
    expect(calls[0].headers.Authorization).toBe(`Bearer ${deepseek.aiApiKey}`);
  });

  it("names a refused key rather than saying échec", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, { error: { message: "Authentication Fails", code: "invalid_api_key" } })));

    const result = await checkKey(resolveAiConfig(deepseek));

    expect(result).toMatchObject({ ok: false, title: "Clé refusée" });
    expect(result.ok === false && result.detail).toContain("Authentication Fails");
  });

  it("tells an empty balance from a bad key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(402, { error: { message: "Insufficient Balance" } })));

    expect(await checkKey(resolveAiConfig(deepseek))).toMatchObject({ ok: false, title: "Crédit épuisé" });
  });

  it("tells an unknown model from a bad key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(404, { error: { message: "Model Not Exist" } })));

    const result = await checkKey(resolveAiConfig({ ...deepseek, aiModel: "pas-un-modele" }));
    expect(result).toMatchObject({ ok: false, title: "Modèle introuvable" });
    expect(result.ok === false && result.detail).toContain("pas-un-modele");
  });

  it("retries without the optional fields before blaming the account", async () => {
    // Some gateways refuse temperature or max_tokens with a 402 or a 400
    // while the model and the messages alone would pass: the test tries that
    // bare request once, and only then reports what it learned.
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        bodies.push(body);
        return body.max_tokens ? jsonResponse(402, { error: { message: "API budget exhausted." } }) : jsonResponse(200, { choices: [{ message: { content: "ok" } }] });
      }),
    );

    const result = await checkKey(resolveAiConfig({ ...deepseek, aiProvider: "mistral", aiApiKey: "mstrl_" + "a".repeat(40) }));

    expect(result).toMatchObject({ ok: true });
    expect(bodies).toHaveLength(2);
    expect(bodies[0].max_tokens).toBe(MAX_TEST_TOKENS);
    expect(bodies[1]).toEqual({ model: expect.any(String), messages: expect.any(Array) });
  });

  it("keeps the vendor's sentence when both attempts are refused", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(402, { error: { message: "API budget exhausted." } })),
    );

    const result = await checkKey(resolveAiConfig({ ...deepseek, aiProvider: "mistral", aiApiKey: "mstrl_" + "a".repeat(40) }));
    expect(result).toMatchObject({ ok: false, title: "Crédit épuisé", detail: "API budget exhausted." });
  });

  it("lets a Mistral key through, whatever its exact length", async () => {
    // The console's keys have changed shape over time, and the screen used to
    // answer a Mistral key with the OpenCode sentence: the vendor decides, not
    // a guess from the app.
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        calls.push(String(init.body));
        return jsonResponse(200, { choices: [{ message: { content: "ok" } }] });
      }),
    );

    const mistral = resolveAiConfig({ ...deepseek, aiProvider: "mistral", aiApiKey: "AbCdEf0123456789AbCdEf01" });
    const shorter = resolveAiConfig({ ...deepseek, aiProvider: "mistral", aiApiKey: "x9Kp2LmQ7rT4vW1z8NbC" });
    expect(await checkKey(mistral)).toMatchObject({ ok: true });
    expect(await checkKey(shorter)).toMatchObject({ ok: true });
    expect(calls).toHaveLength(2);
  });

  it("sends a key that does not look like the vendor documents, with a warning", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(200, { choices: [{ message: { content: "ok" } }] })));

    const unusual = resolveAiConfig({ ...deepseek, aiProvider: "mistral", aiApiKey: "mistral.cle.2026.abcdefghij" });
    const result = await checkKey(unusual);
    expect(result.ok).toBe(true);
    // The vendor accepted it: the documented shape only earns a sentence of
    // warning inside the success, never a refusal.
    expect(result.ok && result.message).toMatch(/Clé acceptée.*quand même envoyée/);
  });

  it("refuses a key with a space in it, which no copy should contain", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await checkKey(resolveAiConfig({ ...deepseek, aiProvider: "mistral", aiApiKey: "AbCdEf0123456789 AbCd" }));
    expect(result).toMatchObject({ ok: false, title: "Clé mal formée" });
    expect(result.ok === false && result.detail).toContain("espace");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("catches a key that was pasted incomplete before spending a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await checkKey(resolveAiConfig({ ...deepseek, aiApiKey: "sk-abc" }));

    expect(result).toMatchObject({ ok: false, title: "Clé mal formée" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says the network failed, not that the key is wrong", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("fetch failed");
    }));

    expect(await checkKey(resolveAiConfig(deepseek))).toMatchObject({ ok: false, title: expect.stringContaining("n'a pas répondu") });
  });

  it("says the URL is not an API when a page answers with 200", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(200, { hello: "world" })));

    expect(await checkKey(resolveAiConfig(deepseek))).toMatchObject({ ok: false, title: "Réponse inattendue" });
  });

  it("refuses to call anything without a key", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await checkKey(resolveAiConfig({ ...deepseek, aiApiKey: null }));

    expect(result).toMatchObject({ ok: false, title: "Clé absente" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lets a local server without a key be tested", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { choices: [{ message: { content: "ok" } }] }));
    vi.stubGlobal("fetch", fetchMock);

    const config = resolveAiConfig({ aiProvider: "custom", aiApiKey: null, aiModel: "llama3", aiBaseUrl: "http://localhost:11434/v1/chat/completions" });
    expect(await checkKey(config)).toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:11434/v1/chat/completions", expect.anything());
  });
});

describe("how long a call may take", () => {
  it("gives a long generation more time than a one-word test", async () => {
    // A real CV on a reasoning model passed 20 s: cut off mid-answer, a first
    // import looked like a failure. The cap now follows what the call asks for.
    vi.useFakeTimers();
    try {
      const started = Date.now();
      const seen: number[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn((_url: string, init: RequestInit) => {
          const signal = init.signal as AbortSignal;
          signal.addEventListener("abort", () => seen.push(Date.now() - started), { once: true });
          return new Promise<Response>((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
          });
        }),
      );

      const config = resolveAiConfig(deepseek);
      const short = callChatCompletions(config, [{ role: "user", content: "ping" }], { maxTokens: 8 });
      const long = callChatCompletions(config, [{ role: "user", content: "un CV entier" }], { maxTokens: 2_400 });

      // Long enough for both caps: each call aborts when its own timer says.
      await vi.advanceTimersByTimeAsync(120_000);
      await Promise.all([short, long]);
      expect(seen).toHaveLength(2);
      expect(seen[0]).toBe(20_000);
      expect(seen[1]).toBeGreaterThan(40_000);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("explainFailure", () => {
  const config = resolveAiConfig(deepseek);
  const failure = (reply: AiReply) => explainFailure(config, reply as Extract<AiReply, { ok: false }>);

  it("maps each status to what the person can act on", () => {
    expect(failure({ ok: false, failure: "http", status: 403 }).title).toBe("Clé refusée");
    expect(failure({ ok: false, failure: "http", status: 402, detail: "API budget exhausted." }).detail).toBe("API budget exhausted.");
    expect(failure({ ok: false, failure: "http", status: 429 }).title).toBe("Trop de requêtes");
    expect(failure({ ok: false, failure: "http", status: 503 }).title).toContain("en difficulté");
    expect(failure({ ok: false, failure: "http", status: 418 }).title).toBe("Erreur 418");
  });

  it("keeps the vendor's sentence and nothing else", () => {
    const { detail } = failure({ ok: false, failure: "http", status: 400, detail: "bad request body" });
    expect(detail).toContain("bad request body");
    expect(detail).not.toMatch(/sk-[a-z]/i);
  });
});

describe("the vendor's own sentence", () => {
  it("is read both where OpenAI nests it and where Mistral states it flat", async () => {
    // Same fact, two shapes: a body read only as { error: { message } } comes
    // back empty from Mistral and the screen then invents a wording.
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(402, { object: "error", message: "API budget exhausted.", type: "billing_api_budget_exhausted", code: "2303" })));
    const flat = await checkKey(resolveAiConfig({ ...deepseek, aiProvider: "mistral", aiApiKey: "mstrl_" + "a".repeat(40) }));
    expect(flat).toMatchObject({ ok: false, title: "Crédit épuisé", detail: "API budget exhausted." });

    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(402, { error: { message: "Insufficient Balance", code: "invalid" } })));
    const nested = await checkKey(resolveAiConfig(deepseek));
    expect(nested).toMatchObject({ ok: false, detail: "Insufficient Balance" });
  });
});
