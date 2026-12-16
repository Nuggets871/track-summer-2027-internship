"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, Loader2, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AI_PROVIDERS, AI_PROVIDER_IDS, isAiProviderId } from "@/lib/ai/catalog";
import { saveAiConfig, deleteAiKey, getAiKeyStatus } from "@/lib/actions/ai-settings";
import { checkAiKey } from "@/lib/ai/check-key.client";
import type { AiCheck, AiStatus } from "@/lib/actions/ai-check-types";
import { AiCheckResult } from "@/components/settings/ai-check-result";

/**
 * Each account connects its own AI key: the app sends the CV, the offers and
 * the letters to that key and to nothing else. The card says which provider is
 * in use, lets the account switch, and never shows a stored key in full.
 *
 * Both buttons ask the vendor before trusting the fields: "Enregistrer"
 * verifies first (a refused key is not written), "Tester la connexion" checks
 * without saving anything.
 */
export function AiSettingsForm({ status }: { status: AiStatus }) {
  const [pending, startTransition] = useTransition();
  const [checking, startChecking] = useTransition();
  const [current, setCurrent] = useState(status);
  const [provider, setProvider] = useState(status.provider);
  const [key, setKey] = useState("");
  const [model, setModel] = useState(status.model);
  const [baseUrl, setBaseUrl] = useState(status.baseUrl);
  const [check, setCheck] = useState<AiCheck | null>(null);

  const spec = AI_PROVIDERS[provider];
  const busy = pending || checking;

  /** The fields as typed. */
  const draft = () => ({
    provider,
    apiKey: key.trim() || undefined,
    model: model.trim() || undefined,
    baseUrl: spec.id === "custom" ? baseUrl.trim() : undefined,
  });

  const save = () => {
    setCheck(null);
    startTransition(async () => {
      try {
        // A key the vendor refuses is not written: the account keeps the
        // configuration that works instead of one that only looks saved.
        const result = await checkAiKey(draft());
        if (!result.ok) {
          setCheck(result);
          toast.error(`${result.title}. Rien n'a été enregistré.`);
          return;
        }
        await saveAiConfig(draft());
        setKey("");
        setCurrent(await getAiKeyStatus());
        setCheck(result);
        toast.success("Clé validée et configuration enregistrée");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
      }
    });
  };

  const test = () => {
    setCheck(null);
    startChecking(async () => {
      try {
        const result = await checkAiKey(draft());
        setCheck(result);
        if (!result.ok) toast.error(result.title);
      } catch {
        setCheck({ ok: false, title: "Test impossible", detail: "Le serveur n'a pas répondu. Réessaie dans un instant." });
      }
    });
  };

  const remove = () => {
    startTransition(async () => {
      await deleteAiKey();
      setCurrent(await getAiKeyStatus());
      setCheck(null);
      setKey("");
      toast.success("Clé supprimée");
    });
  };

  return (
    <Card>
      <CardHeader className="flex-col items-start gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Intelligence artificielle</CardTitle>
          {current.configured ? (
            <Badge variant="success">
              <CheckCircle2 className="size-3" /> {current.providerLabel}
              {current.source === "env" ? " (clé de l'instance)" : ""}
            </Badge>
          ) : (
            <Badge variant="outline">
              <XCircle className="size-3" /> Non configuré
            </Badge>
          )}
        </div>
        <CardDescription>
          Ta clé reste dans ton compte et sert uniquement à cette application. Elle n&apos;est jamais affichée en entier.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {current.masked && (
          <p className="text-sm text-muted-foreground">
            Clé actuelle : <span className="font-mono">{current.masked}</span>
            {current.model ? ` · modèle ${current.model}` : ""}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">Fournisseur</label>
            <Select
              value={provider}
              onValueChange={(value) => {
                if (!isAiProviderId(value)) return;
                setProvider(value);
                setCheck(null);
                // A model belongs to one vendor: clear it so the default of the
                // new provider applies instead of sending an unknown id.
                setModel("");
              }}
            >
              <SelectTrigger>
                <SelectValue>{AI_PROVIDERS[provider].label}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {AI_PROVIDER_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {AI_PROVIDERS[id].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">Modèle</label>
            <Input
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setCheck(null);
              }}
              placeholder={spec.defaultModel || "nom-du-modèle"}
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">Clé API</label>
            <PasswordInput
              id="ai-key"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                setCheck(null);
              }}
              placeholder={current.masked ? "Coller une nouvelle clé pour la remplacer" : spec.keyPlaceholder}
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          {spec.id === "custom" && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">
                URL du endpoint <span className="font-normal">(Chat Completions complet)</span>
              </label>
              <Input
                value={baseUrl}
                onChange={(e) => {
                  setBaseUrl(e.target.value);
                  setCheck(null);
                }}
                placeholder="http://localhost:11434/v1/chat/completions"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          )}
        </div>

        <p className="flex flex-wrap items-center gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
          {spec.hint}
          {spec.helpUrl && (
            <a
              href={spec.helpUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4"
            >
              Obtenir une clé <ExternalLink className="size-3" />
            </a>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button shape="pill" onClick={save} disabled={busy}>
            {pending ? (
              <>
                <Loader2 className="animate-spin" /> Vérification...
              </>
            ) : (
              "Enregistrer"
            )}
          </Button>
          <Button variant="soft" shape="pill" size="sm" onClick={test} disabled={busy}>
            {checking ? (
              <>
                <Loader2 className="animate-spin" /> Test en cours...
              </>
            ) : (
              "Tester la connexion"
            )}
          </Button>
          {current.source === "database" && (
            <Button variant="ghost" size="sm" onClick={remove} disabled={busy}>
              <Trash2 className="size-3.5" /> Supprimer la clé
            </Button>
          )}
        </div>

        <AiCheckResult check={check} />
      </CardContent>
    </Card>
  );
}
