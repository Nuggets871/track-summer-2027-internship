/**
 * A vendor that reasons before answering counts the reasoning in the output
 * cap. Sent a cap sized for the answer alone, it spends it all thinking and
 * returns 200 with an empty message and finish_reason "length", which reached
 * the screen as "the model returned nothing usable". These tests pin the two
 * answers: a floor under the cap, and a cut named as a cut.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  callChatCompletions,
  checkKey,
  effectiveMaxTokens,
  explainFailure,
  MAX_TEST_TOKENS,
  type AiReply,
} from "@/lib/ai/providers/openai-compatible";
import { resolveAiConfig, type AiCredentialRow } from "@/lib/ai/config";
import { AI_PROVIDERS } from "@/lib/ai/catalog";

const go: AiCredentialRow = { aiProvider: "opencode-go", aiApiKey: "oc_sk_c604ee762cd7_nzpz8f7e", aiModel: null, aiBaseUrl: null };
const deepseek: AiCredentialRow = { aiProvider: "deepseek", aiApiKey: "sk-" + "a".repeat(32), aiModel: null, aiBaseUrl: null };

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function stubFetch(reply: unknown) {
  const calls: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)));
      return jsonResponse(200, reply);
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the output cap of a reasoning vendor", () => {
  it("raises a prompt's cap to the provider floor", async () => {
    const calls = stubFetch({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] });

    await callChatCompletions(resolveAiConfig(go), [{ role: "user", content: "un CV" }], { jsonMode: true, maxTokens: 2_400 });

    // 2 400 was measured to be spent entirely on reasoning for a full CV.
    expect(calls[0].max_tokens).toBe(AI_PROVIDERS["opencode-go"].minMaxTokens);
    expect(calls[0].max_tokens).toBeGreaterThanOrEqual(8_000);
  });

  it("leaves a vendor without a floor, and the key test, as cheap as asked", () => {
    expect(effectiveMaxTokens(resolveAiConfig(deepseek), 1_500)).toBe(1_500);
  });

  it("keeps the key test a one-word request on OpenCode Go", async () => {
    const calls = stubFetch({ choices: [{ finish_reason: "stop", message: { content: "ok" } }] });
    expect(await checkKey(resolveAiConfig(go))).toMatchObject({ ok: true });
    // Under the provider's floor on purpose, so a probe costs a fraction of a
    // real call, and yet wide enough that a reasoning model finishes "ping":
    // at 16 tokens it spent the cap thinking and wrote nothing (live).
    expect(calls[0].max_tokens).toBe(MAX_TEST_TOKENS);
    expect(MAX_TEST_TOKENS).toBeGreaterThan(16);
    expect(MAX_TEST_TOKENS).toBeLessThan(AI_PROVIDERS["opencode-go"].minMaxTokens!);
  });
});

describe("a reply cut by the cap", () => {
  it("is reported as cut, not as an answer", async () => {
    // The exact shape the gateway sent for a full CV at max_tokens 2 400.
    stubFetch({ choices: [{ finish_reason: "length", message: { role: "assistant", content: "", reasoning_content: "We need to extract..." } }] });

    const reply = await callChatCompletions(resolveAiConfig(go), [{ role: "user", content: "un CV" }], { maxTokens: 100 });

    expect(reply).toMatchObject({ ok: false, failure: "shape", truncated: true });
  });

  it("says what happened and what to do, rather than blaming the URL", () => {
    const config = resolveAiConfig(go);
    const { title, detail } = explainFailure(config, { ok: false, failure: "shape", truncated: true } as Extract<AiReply, { ok: false }>);

    expect(title).toBe("Réponse coupée");
    expect(detail).toMatch(/limite de longueur/);
    expect(detail).not.toMatch(/chat\/completions/);
  });
});
