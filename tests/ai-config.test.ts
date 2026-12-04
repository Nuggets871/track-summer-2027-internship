import { describe, expect, it } from "vitest";
import { resolveAiConfig, type AiCredentialRow } from "@/lib/ai/config";

const blank: AiCredentialRow = { aiProvider: "deepseek", aiApiKey: null, aiModel: null, aiBaseUrl: null };

describe("resolveAiConfig", () => {
  it("falls back to the instance key for a DeepSeek account", () => {
    const config = resolveAiConfig(blank, { DEEPSEEK_API_KEY: "sk-env" });
    expect(config).toMatchObject({ ready: true, apiKey: "sk-env", model: "deepseek-flash" });
  });

  it("prefers the account's own key over the instance one", () => {
    const config = resolveAiConfig({ ...blank, aiApiKey: "sk-account" }, { DEEPSEEK_API_KEY: "sk-env" });
    expect(config.apiKey).toBe("sk-account");
  });

  it("still reads the legacy column of an older account", () => {
    const config = resolveAiConfig({ ...blank, deepseekApiKey: "sk-legacy" });
    expect(config.apiKey).toBe("sk-legacy");
  });

  it("never sends a DeepSeek key to another provider", () => {
    const config = resolveAiConfig({ ...blank, aiProvider: "mistral" }, { DEEPSEEK_API_KEY: "sk-env" });
    expect(config.ready).toBe(false);
    expect(config.missing).toBe("key");
    expect(config.apiKey).toBeNull();
  });

  it("uses the model the account typed, or the provider default", () => {
    expect(resolveAiConfig({ ...blank, aiApiKey: "sk", aiModel: "custom-model" }).model).toBe("custom-model");
    expect(resolveAiConfig({ ...blank, aiProvider: "mistral", aiApiKey: "sk" }).model).toBe("mistral-small-latest");
  });

  it("accepts a custom endpoint without a key, and refuses one that is not an URL", () => {
    const local = resolveAiConfig({
      aiProvider: "custom",
      aiApiKey: null,
      aiModel: "llama3",
      aiBaseUrl: "http://localhost:11434/v1/chat/completions",
    });
    expect(local.ready).toBe(true);

    const wrong = resolveAiConfig({
      aiProvider: "custom",
      aiApiKey: null,
      aiModel: "llama3",
      aiBaseUrl: "localhost:11434",
    });
    expect(wrong.ready).toBe(false);
    expect(wrong.missing).toBe("endpoint");
  });

  it("needs a model on a custom endpoint", () => {
    const config = resolveAiConfig({
      aiProvider: "custom",
      aiApiKey: null,
      aiModel: null,
      aiBaseUrl: "http://localhost:11434/v1/chat/completions",
    });
    expect(config.missing).toBe("model");
  });

  it("ignores an unknown provider id instead of crashing", () => {
    const config = resolveAiConfig({ ...blank, aiProvider: "gone-vendor", aiApiKey: "sk" });
    expect(config.spec.id).toBe("deepseek");
    expect(config.ready).toBe(true);
  });
});
