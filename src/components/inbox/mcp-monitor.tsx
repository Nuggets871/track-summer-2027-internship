import Link from "next/link";
import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import type { McpSummary } from "@/lib/data/mcp";

/**
 * The connected assistants, reduced to one line of status: which one called
 * last, and when. It used to be a
 * three-figure panel with its own title and explanation, which is a lot of
 * screen for a feature that is usually idle.
 */
export function McpMonitor({ summary }: { summary: McpSummary }) {
  const { lastActivity, lastCall, totalCreated, pending, connections } = summary;
  // The latest of a tool call (logged) and a mere handshake (lastUsedAt).
  const latest =
    lastCall && (!lastActivity || lastCall.at > lastActivity.createdAt)
      ? { name: lastCall.name, at: lastCall.at }
      : lastActivity
        ? { name: lastActivity.connectionName ?? "Assistant", at: lastActivity.createdAt }
        : null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <Activity className="size-4 text-display-accent" />
        {latest ? (
          `${latest.name} · ${formatDateTime(latest.at)}`
        ) : connections > 0 ? (
          "En attente du premier appel"
        ) : (
          <Link href="/agent?tab=connexions" className="underline-offset-2 hover:text-foreground hover:underline">
            Connecter un assistant
          </Link>
        )}
      </span>
      {totalCreated > 0 && <span>{totalCreated} piste{totalCreated > 1 ? "s" : ""} déposée{totalCreated > 1 ? "s" : ""}</span>}
      {pending > 0 && <Badge variant="primary">{pending} à trier</Badge>}
    </div>
  );
}
