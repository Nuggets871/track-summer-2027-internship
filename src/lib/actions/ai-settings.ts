"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserForAction } from "@/lib/auth/dal";
import { getProvider } from "@/lib/ai/provider";
import { getOrCreateSettingsRow } from "@/lib/data/settings";
import { AI_PROVIDERS, isAiProviderId } from "@/lib/ai/catalog";
import { resolveAiConfig } from "@/lib/ai/config";
import type { AiStatus } from "@/lib/actions/ai-check-types";

export type { AiStatus };

function maskKey(key: string): string {
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 3)}••••••${key.slice(-4)}`;
}

/**
 * The AI settings of the signed-in account. Reading and writing go through the
 * account's own `Setting` row: an earlier build used a legacy row that belonged
 * to no account, so a saved key never appeared here.
 */
export async function getAiKeyStatus(): Promise<AiStatus> {
  const setting = await getOrCreateSettingsRow();
  const config = resolveAiConfig(setting, { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY });

  const storedInRow = setting.aiApiKey || (config.spec.id === "deepseek" ? setting.deepseekApiKey : null) || null;
  const source = storedInRow ? "database" : config.apiKey ? "env" : "none";

  return {
    configured: config.ready,
    masked: config.apiKey ? maskKey(config.apiKey) : null,
    source,
    provider: config.spec.id,
    providerLabel: config.spec.label,
    model: config.model,
    baseUrl: setting.aiBaseUrl ?? "",
    missing: config.missing,
  };
}

const saveSchema = z.object({
  provider: z.string(),
  apiKey: z.string().max(400).optional(),
  model: z.string().max(120).optional(),
  baseUrl: z.string().max(400).optional(),
});

/** Saves this account's provider, key, model and optional custom endpoint. */
export async function saveAiConfig(raw: z.infer<typeof saveSchema>) {
  const data = saveSchema.parse(raw);
  if (!isAiProviderId(data.provider)) throw new Error("Fournisseur inconnu.");
  const spec = AI_PROVIDERS[data.provider];

  const apiKey = data.apiKey?.trim() || null;
  if (!apiKey && !spec.keyOptional) throw new Error("Colle une clé API avant d'enregistrer.");

  const customUrl = data.baseUrl?.trim() ?? "";
  if (spec.id === "custom") {
    if (!/^https?:\/\/\S+$/i.test(customUrl)) {
      throw new Error("L'URL doit commencer par http:// ou https://.");
    }
  }

  const model = data.model?.trim() || null;
  if (spec.id === "custom" && !model) throw new Error("Indique le nom du modèle à appeler.");

  const { id: userId } = await requireUserForAction();
  await getOrCreateSettingsRow();
  await prisma.setting.update({
    where: { userId },
    data: {
      aiProvider: spec.id,
      aiApiKey: apiKey,
      aiModel: model,
      aiBaseUrl: spec.id === "custom" ? customUrl : null,
      // The legacy column is cleared so it can never shadow the new one.
      deepseekApiKey: null,
    },
  });

  revalidatePath("/", "layout");
}

export async function deleteAiKey() {
  const { id: userId } = await requireUserForAction();
  await getOrCreateSettingsRow();
  await prisma.setting.update({
    where: { userId },
    data: { aiApiKey: null, deepseekApiKey: null },
  });
  revalidatePath("/", "layout");
}

export async function testAiConnection(): Promise<{ ok: boolean; message: string }> {
  // Without a session the provider falls back to the instance key.
  await requireUserForAction();
  const provider = await getProvider();
  return provider.testConnection();
}
