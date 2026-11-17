import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import type { McpSummary } from "@/lib/data/mcp";

/**
 * The ChatGPT connection, reduced to one line of status. It used to be a
 * three-figure panel with its own title and explanation, which is a lot of
 * screen for a feature that is usually idle.
 */
export function McpMonitor({ summary }: { summary: McpSummary }) {
  const { lastActivity, totalCreated, pending } = summary;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <Activity className="size-3.5" />
        {lastActivity ? `ChatGPT · ${formatDateTime(lastActivity.createdAt)}` : "ChatGPT non connecté"}
      </span>
      {totalCreated > 0 && <span>· {totalCreated} piste{totalCreated > 1 ? "s" : ""} déposée{totalCreated > 1 ? "s" : ""}</span>}
      {pending > 0 && <Badge variant="primary">{pending} à trier</Badge>}
    </div>
  );
}
