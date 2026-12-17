"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, MessageCircle, Plug, Plus, RefreshCw, ShieldCheck, Sparkles, SquareTerminal, Unplug, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Hint } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { AccessChoice, ACCESS_LEVELS } from "@/components/inbox/access-choice";
import {
  createMcpConnection,
  mcpConnectionLastUse,
  renewMcpConnection,
  revokeMcpConnection,
  setMcpConnectionAccess,
  type CreatedMcpConnection,
} from "@/lib/actions/mcp-connections";
import type { McpConnectionRow } from "@/lib/data/mcp";
import type { McpAccess, McpClient } from "@/lib/mcp/connections";
import { cn, formatDate } from "@/lib/utils";

const MAX_CONNECTIONS = 10;

/** The assistants the setup is written for. Generic marks, no brand logo. */
const CLIENTS: Record<McpClient, { label: string; hint: string; icon: LucideIcon; tint: string }> = {
  chatgpt: { label: "ChatGPT", hint: "Connecteur, mode développeur", icon: MessageCircle, tint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
  claude: { label: "Claude", hint: "Connecteur personnalisé", icon: Sparkles, tint: "bg-orange-500/12 text-orange-600 dark:text-orange-400" },
  code: { label: "Cursor, Claude Code", hint: "Configuration MCP", icon: SquareTerminal, tint: "bg-zinc-500/12 text-zinc-700 dark:text-zinc-300" },
  other: { label: "Autre assistant", hint: "Tout client MCP", icon: Plug, tint: "bg-violet-500/12 text-violet-600 dark:text-violet-400" },
};
const CLIENT_ORDER: McpClient[] = ["chatgpt", "claude", "code", "other"];

/** What to ask once it is plugged in: the first sentence is the hardest. */
const FIRST_REQUESTS: Record<McpAccess, string[]> = {
  STANDARD: [
    "Trouve-moi 10 offres de stage qui collent à mon profil et ajoute-les à mes pistes.",
    "Liste 5 entreprises à qui envoyer une candidature spontanée.",
    "Prépare le CV et la lettre de ma candidature la plus récente.",
  ],
  FULL: [
    "Relis mon profil et propose-moi ce qu'il faudrait compléter, puis mets-le à jour avec mon accord.",
    "Estime ma compatibilité avec chacune de mes candidatures sans analyse.",
    "Écris toi-même le CV et la lettre de ma candidature la plus récente.",
  ],
};

function since(date: Date): string {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return "hier";
  if (days < 30) return `il y a ${days} j`;
  return `le ${formatDate(date)}`;
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (value: string, id = value) =>
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(id);
        setTimeout(() => setCopied((current) => (current === id ? null : current)), 1200);
      })
      .catch(() => toast.error("Impossible de copier : sélectionne le texte à la main."));
  return { copied, copy };
}

function CopyField({ label, value }: { label: string; value: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[13px] font-semibold text-foreground">{label}</span>
      <div className="flex items-start gap-2">
        <pre className="min-w-0 flex-1 whitespace-pre-wrap break-all rounded-lg border border-border bg-surface-hover px-3 py-2 font-mono text-[12px] text-foreground">{value}</pre>
        <Hint label={copied ? "Copié" : "Copier"}>
          <Button type="button" size="icon-sm" variant="outline" onClick={() => copy(value)} aria-label={`Copier : ${label}`}>
            {copied ? <Check className="text-success" /> : <Copy />}
          </Button>
        </Hint>
      </div>
    </div>
  );
}

/** The assistant, the folder, and offers travelling from one to the other. */
function AgentIllustration() {
  const path = "M 92 70 C 140 30, 180 110, 228 70";
  return (
    <svg viewBox="0 0 320 140" className="h-auto w-full max-w-[320px]" aria-hidden>
      <path d={path} fill="none" stroke="var(--color-primary)" strokeOpacity="0.35" strokeWidth="2.5" strokeDasharray="4 8" strokeLinecap="round" className="agent-flow" />
      {[0, 0.6, 1.2].map((delay) => (
        <circle key={delay} r="5" fill="var(--color-primary)" style={{ offsetPath: `path("${path}")`, animation: `agent-travel 1.8s ${delay}s ease-in-out infinite` }} />
      ))}
      <g className="agent-float">
        <rect x="20" y="34" width="72" height="62" rx="18" fill="var(--color-primary-soft)" stroke="var(--color-primary)" strokeWidth="2" />
        <path d="M 40 96 L 36 112 L 54 96" fill="var(--color-primary-soft)" stroke="var(--color-primary)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="44" cy="62" r="4" fill="var(--color-primary)" />
        <circle cx="56" cy="62" r="4" fill="var(--color-primary)" />
        <circle cx="68" cy="62" r="4" fill="var(--color-primary)" />
      </g>
      <g className="agent-float" style={{ animationDelay: "1.6s" }}>
        <path d="M 230 46 h 26 l 8 9 h 38 a 6 6 0 0 1 6 6 v 44 a 6 6 0 0 1 -6 6 h -72 a 6 6 0 0 1 -6 -6 v -53 a 6 6 0 0 1 6 -6 z" fill="var(--color-surface)" stroke="var(--color-primary)" strokeWidth="2" />
        <rect x="244" y="70" width="50" height="5" rx="2.5" fill="var(--color-primary)" fillOpacity="0.5" />
        <rect x="244" y="82" width="36" height="5" rx="2.5" fill="var(--color-primary)" fillOpacity="0.3" />
        <rect x="244" y="94" width="42" height="5" rx="2.5" fill="var(--color-primary)" fillOpacity="0.3" />
      </g>
    </svg>
  );
}

function ClientTiles({ onPick, disabled }: { onPick: (client: McpClient) => void; disabled: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {CLIENT_ORDER.map((client) => {
        const { label, hint, icon: Icon, tint } = CLIENTS[client];
        return (
          <button
            key={client}
            type="button"
            disabled={disabled}
            onClick={() => onPick(client)}
            className="group flex items-center gap-3 rounded-[18px] border border-border bg-surface p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md disabled:pointer-events-none disabled:opacity-50"
          >
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tint)}>
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-foreground">{label}</span>
              <span className="block text-[12px] text-muted-foreground">{hint}</span>
            </span>
            <Plus className="size-4 text-subtle-foreground transition-colors group-hover:text-primary" />
          </button>
        );
      })}
    </div>
  );
}

/** What to paste where, for the assistant picked. */
function SetupSteps({ connection }: { connection: CreatedMcpConnection }) {
  const urlWithKey = `${connection.endpoint}?key=${connection.key}`;
  if (connection.client === "chatgpt" || connection.client === "claude") {
    const steps =
      connection.client === "chatgpt"
        ? ["Dans ChatGPT : Paramètres, Applications et connecteurs, active le mode développeur.", "Crée un connecteur et colle cette adresse.", "Authentification : « Aucune », la clé est déjà dans l'adresse."]
        : ["Dans Claude : Paramètres, Connecteurs, ajoute un connecteur personnalisé.", "Colle cette adresse, sans rien remplir d'autre."];
    return (
      <div className="flex flex-col gap-3">
        <CopyField label="Adresse du connecteur" value={urlWithKey} />
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
    );
  }
  const config = JSON.stringify(
    { mcpServers: { "stage-copilot": { url: connection.endpoint, headers: { Authorization: `Bearer ${connection.key}` } } } },
    null,
    2,
  );
  const command = `claude mcp add --transport http stage-copilot ${connection.endpoint} --header "Authorization: Bearer ${connection.key}"`;
  return (
    <div className="flex flex-col gap-3">
      {connection.client === "code" && <CopyField label="Commande Claude Code" value={command} />}
      <CopyField label={connection.client === "code" ? "Ou dans Cursor (mcp.json)" : "Configuration MCP"} value={config} />
      {connection.client === "other" && <CopyField label="Adresse avec la clé, pour un client sans en-tête" value={urlWithKey} />}
    </div>
  );
}

/**
 * The key, shown this once, and the steps for its assistant. It then waits
 * for the first call and says so when it comes: the person knows it works
 * without leaving the page.
 */
function SetupDialog({ connection, onClose }: { connection: CreatedMcpConnection | null; onClose: () => void }) {
  const router = useRouter();
  const [connectedAt, setConnectedAt] = useState<Date | null>(null);
  const { copied, copy } = useCopy();

  // Keyed on the key by its parent: a new connection starts from "waiting".
  useEffect(() => {
    if (!connection) return;
    let stopped = false;
    const timer = setInterval(async () => {
      const lastUse = await mcpConnectionLastUse(connection.id).catch(() => null);
      if (lastUse && !stopped) {
        stopped = true;
        clearInterval(timer);
        setConnectedAt(lastUse);
        router.refresh();
      }
    }, 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [connection, router]);

  const client = connection ? CLIENTS[connection.client] : null;

  return (
    <Dialog open={connection !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        {connection && client && (
          <>
            <DialogHeader>
              <DialogTitle>Brancher {connection.name}</DialogTitle>
              <DialogDescription>La clé ne s&apos;affiche qu&apos;une fois. Si tu la perds, demande une nouvelle clé depuis la liste.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5 pb-5">
              <SetupSteps connection={connection} />

              <div
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors",
                  connectedAt ? "border-success/40 bg-success-soft" : "border-dashed border-border bg-surface-muted/40",
                )}
                aria-live="polite"
              >
                {connectedAt ? (
                  <span className="grid size-7 shrink-0 animate-pop place-items-center rounded-full bg-success text-white">
                    <Check className="size-4" />
                  </span>
                ) : (
                  <span className="relative grid size-7 shrink-0 place-items-center">
                    <span className="agent-ping absolute size-3 rounded-full bg-primary" />
                    <span className="size-3 rounded-full bg-primary" />
                  </span>
                )}
                <p className="text-[13px] text-foreground">
                  {connectedAt ? (
                    <>
                      <span className="font-semibold">C&apos;est branché.</span> {connection.name} vient d&apos;appeler, tu peux lui parler.
                    </>
                  ) : (
                    <>
                      <span className="font-semibold">En attente du premier appel.</span>{" "}
                      <span className="text-muted-foreground">Active le connecteur dans une conversation : cette ligne passe au vert dès qu&apos;il répond.</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-foreground">Pour commencer, demande-lui</span>
                {FIRST_REQUESTS[connection.access].map((request) => (
                  <button
                    key={request}
                    type="button"
                    onClick={() => copy(request)}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-[13px] text-foreground transition-colors hover:border-primary/50 hover:bg-primary-soft/40"
                  >
                    <span className="min-w-0 flex-1">« {request} »</span>
                    {copied === request ? <Check className="size-3.5 shrink-0 text-success" /> : <Copy className="size-3.5 shrink-0 text-subtle-foreground" />}
                  </button>
                ))}
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" onClick={onClose}>
                {connectedAt ? "Terminé" : "Je finirai plus tard"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ConnectionRow({
  connection,
  pending,
  onAccess,
  onRenew,
  onRevoke,
}: {
  connection: McpConnectionRow;
  pending: boolean;
  onAccess: () => void;
  onRenew: () => void;
  onRevoke: () => void;
}) {
  const full = connection.access === "FULL";
  const { icon: Icon, tint } = CLIENTS[connection.client];
  const live = connection.lastUsedAt !== null;
  return (
    <li className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 first:border-t-0">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tint)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
          <span className="truncate">{connection.name}</span>
          <Hint label={`Clé se terminant par ${connection.tokenHint}, créée le ${formatDate(connection.createdAt)}`}>
            <span className="font-mono text-[11px] font-normal text-subtle-foreground">…{connection.tokenHint}</span>
          </Hint>
          <Badge variant={full ? "warning" : "outline"} className="h-5 px-2 text-[11px]">
            {full ? <KeyRound className="size-3" /> : <ShieldCheck className="size-3" />}
            {ACCESS_LEVELS[connection.access].label}
          </Badge>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
          <span className={cn("inline-flex items-center gap-1.5 font-medium", live ? "text-success" : "text-warning")}>
            <span className={cn("size-1.5 rounded-full", live ? "bg-success" : "bg-warning")} />
            {live ? "Connecté" : "En attente du premier appel"}
          </span>
          {connection.lastUsedAt && <span>· dernier appel {since(connection.lastUsedAt)}</span>}
          {connection.leads > 0 && (
            <span>
              · {connection.leads} piste{connection.leads > 1 ? "s" : ""} apportée{connection.leads > 1 ? "s" : ""}
            </span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-1">
        <Hint label={full && connection.accessChangedAt ? `Accès complet depuis le ${formatDate(connection.accessChangedAt)}` : "Choisir ce que cet assistant peut faire"}>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={onAccess}>
            {full ? <KeyRound /> : <ShieldCheck />} Accès
          </Button>
        </Hint>
        <Hint label={live ? "Remplacer la clé, si elle a fuité ou que tu l'as perdue" : "Afficher une nouvelle clé à coller"}>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={onRenew}>
            <RefreshCw /> Nouvelle clé
          </Button>
        </Hint>
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={onRevoke} className="text-danger hover:bg-danger-soft">
          <Unplug /> Déconnecter
        </Button>
      </div>
    </li>
  );
}

/**
 * The access of a new connection, chosen before its key is made: standard by
 * default, full only when the person picks it and confirms with the button.
 */
function CreateDialog({
  client,
  pending,
  onCreate,
  onClose,
}: {
  client: McpClient | null;
  pending: boolean;
  onCreate: (client: McpClient, access: McpAccess) => void;
  onClose: () => void;
}) {
  const [access, setAccess] = useState<McpAccess>("STANDARD");
  return (
    <Dialog open={client !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        {client && (
          <>
            <DialogHeader>
              <DialogTitle>Que peut faire {CLIENTS[client].label.split(",")[0]} ?</DialogTitle>
              <DialogDescription>Tu pourras changer cet accès à tout moment depuis la liste des connexions.</DialogDescription>
            </DialogHeader>
            <DialogBody className="pb-5">
              <AccessChoice value={access} onChange={setAccess} disabled={pending} />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
                Annuler
              </Button>
              <Button type="button" onClick={() => onCreate(client, access)} disabled={pending}>
                {access === "FULL" ? "Créer avec l'accès complet" : "Créer la connexion"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Changes what an existing connection may do. */
function AccessDialog({
  connection,
  pending,
  onSave,
  onClose,
}: {
  connection: McpConnectionRow | null;
  pending: boolean;
  onSave: (connection: McpConnectionRow, access: McpAccess) => void;
  onClose: () => void;
}) {
  const [access, setAccess] = useState<McpAccess>(connection?.access ?? "STANDARD");
  return (
    <Dialog open={connection !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        {connection && (
          <>
            <DialogHeader>
              <DialogTitle>Accès de {connection.name}</DialogTitle>
              <DialogDescription>Le changement vaut dès son prochain appel, sans nouvelle clé.</DialogDescription>
            </DialogHeader>
            <DialogBody className="pb-5">
              <AccessChoice value={access} onChange={setAccess} disabled={pending} />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
                Annuler
              </Button>
              <Button type="button" onClick={() => onSave(connection, access)} disabled={pending || access === connection.access}>
                Enregistrer
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Agent IA > Connexions. With nothing connected, it explains what an
 * assistant does here and lets the person pick one; once connected, each
 * assistant has its status and can get a new key or be cut off.
 */
export function AgentConnections({ connections }: { connections: McpConnectionRow[] }) {
  const [setup, setSetup] = useState<CreatedMcpConnection | null>(null);
  const [picking, setPicking] = useState(false);
  const [choosingFor, setChoosingFor] = useState<McpClient | null>(null);
  const [editingAccess, setEditingAccess] = useState<McpConnectionRow | null>(null);
  const [pending, startTransition] = useTransition();
  const { confirm, confirmDialog } = useConfirm();

  const open = (result: Awaited<ReturnType<typeof createMcpConnection>>) => {
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setPicking(false);
    setChoosingFor(null);
    setSetup(result.connection);
  };

  const choose = (client: McpClient) => {
    setPicking(false);
    setChoosingFor(client);
  };

  const create = (client: McpClient, access: McpAccess) =>
    startTransition(async () => open(await createMcpConnection(CLIENTS[client].label.split(",")[0], client, access)));

  const changeAccess = async (connection: McpConnectionRow, access: McpAccess) => {
    if (access === "FULL") {
      const accepted = await confirm({
        title: "Donner l'accès complet",
        message: `${connection.name} pourra modifier ton profil, tes candidatures et tes documents depuis sa propre IA. Tu peux revenir à l'accès standard à tout moment.`,
        confirmLabel: "Donner l'accès complet",
        destructive: false,
      });
      if (!accepted) return;
    }
    startTransition(async () => {
      const result = await setMcpConnectionAccess(connection.id, access);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setEditingAccess(null);
      toast.success(access === "FULL" ? `${connection.name} a l'accès complet` : `${connection.name} revient à l'accès standard`);
    });
  };

  const renew = async (connection: McpConnectionRow) => {
    if (connection.lastUsedAt) {
      const accepted = await confirm({
        title: "Nouvelle clé",
        message: `L'ancienne clé de ${connection.name} cessera de marcher tout de suite : il faudra coller la nouvelle dans l'assistant.`,
        confirmLabel: "Remplacer la clé",
        destructive: false,
      });
      if (!accepted) return;
    }
    startTransition(async () => open(await renewMcpConnection(connection.id)));
  };

  const revoke = async (connection: McpConnectionRow) => {
    const accepted = await confirm({
      title: "Déconnecter l'assistant",
      message: `${connection.name} ne pourra plus rien lire ni ajouter sur ton compte. Les pistes qu'il a apportées restent.`,
      confirmLabel: "Déconnecter",
    });
    if (!accepted) return;
    startTransition(async () => {
      await revokeMcpConnection(connection.id);
      toast.success(`${connection.name} est déconnecté`);
    });
  };

  const dialogs = (
    <>
      <SetupDialog key={setup?.key ?? "none"} connection={setup} onClose={() => setSetup(null)} />
      <CreateDialog key={`create-${choosingFor ?? "none"}`} client={choosingFor} pending={pending} onCreate={create} onClose={() => setChoosingFor(null)} />
      <AccessDialog key={`access-${editingAccess?.id ?? "none"}`} connection={editingAccess} pending={pending} onSave={changeAccess} onClose={() => setEditingAccess(null)} />
      {confirmDialog}
    </>
  );

  if (connections.length === 0) {
    return (
      <section className="overflow-hidden rounded-[28px] border border-border/70 bg-surface shadow-[var(--panel-shadow)]">
        <div className="grid items-center gap-6 bg-hero-ground p-6 md:grid-cols-[minmax(0,1fr)_auto] md:p-8">
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-[26px] font-semibold leading-[1.1] tracking-[-0.03em] text-foreground [font-style:var(--display-style)]">Branche ton assistant, il cherche pour toi</h2>
            <ol className="flex flex-col gap-2 text-[14px] text-muted-foreground">
              {[
                ["Choisis ton assistant", "ChatGPT, Claude ou un outil de code."],
                ["Colle l'adresse qu'on te donne", "Une minute, dans ses réglages."],
                ["Demande-lui des stages", "Il les dépose dans tes pistes, tu tries."],
              ].map(([title, detail], index) => (
                <li key={title} className="flex items-start gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-[12px] font-semibold tabular-nums text-primary-soft-foreground">{index + 1}</span>
                  <span>
                    <span className="font-semibold text-foreground">{title}</span> · {detail}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="hidden justify-center md:flex">
            <AgentIllustration />
          </div>
        </div>
        <div className="border-t border-border p-6 md:px-8">
          <ClientTiles onPick={choose} disabled={pending} />
          <p className="mt-3 text-[12px] text-muted-foreground">Il ne voit que ton compte, avec l&apos;accès que tu choisis, et tu peux le déconnecter à tout moment.</p>
        </div>
        {dialogs}
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="overflow-hidden rounded-[22px] border border-border/70 bg-surface shadow-[var(--panel-shadow)]">
        {connections.map((connection) => (
          <ConnectionRow key={connection.id} connection={connection} pending={pending} onAccess={() => setEditingAccess(connection)} onRenew={() => renew(connection)} onRevoke={() => revoke(connection)} />
        ))}
      </ul>
      <Button type="button" variant="soft" shape="pill" className="self-start" disabled={pending || connections.length >= MAX_CONNECTIONS} onClick={() => setPicking(true)}>
        <Plus /> Ajouter un assistant
      </Button>

      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Quel assistant brancher ?</DialogTitle>
          </DialogHeader>
          <DialogBody className="pb-5">
            <ClientTiles onPick={choose} disabled={pending} />
          </DialogBody>
        </DialogContent>
      </Dialog>
      {dialogs}
    </div>
  );
}
