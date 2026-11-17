import { getAdvertisedLeads, getSpontaneousLeads } from "@/lib/data/leads";
import { getMcpSummary } from "@/lib/data/mcp";
import { InboxView } from "@/components/inbox/inbox-view";
import { McpMonitor } from "@/components/inbox/mcp-monitor";

export const metadata = { title: "Pistes" };

export default async function InboxPage() {
  const [advertisedLeads, spontaneousLeads, summary] = await Promise.all([
    getAdvertisedLeads(),
    getSpontaneousLeads(),
    getMcpSummary(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Pistes</h1>
        <McpMonitor summary={summary} />
      </div>
      <InboxView advertisedLeads={advertisedLeads} spontaneousLeads={spontaneousLeads} />
    </div>
  );
}
