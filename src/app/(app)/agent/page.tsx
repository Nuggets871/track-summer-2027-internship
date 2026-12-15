import { getAdvertisedLeads, getSpontaneousLeads } from "@/lib/data/leads";
import { getMcpConnections, getMcpSummary } from "@/lib/data/mcp";
import { InboxView } from "@/components/inbox/inbox-view";
import { McpMonitor } from "@/components/inbox/mcp-monitor";
import { AgentConnections } from "@/components/inbox/agent-connections";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const metadata = { title: "Agent IA" };

const TABS = ["pistes", "connexions"];

/**
 * The assistant working for the student, in one place: what it brought in to
 * sort, and the connections that let it in.
 */
export default async function AgentPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [advertisedLeads, spontaneousLeads, summary, connections, { tab }] = await Promise.all([
    getAdvertisedLeads(),
    getSpontaneousLeads(),
    getMcpSummary(),
    getMcpConnections(),
    searchParams,
  ]);
  const leadCount = advertisedLeads.length + spontaneousLeads.length;
  // Nothing to sort and nothing connected yet: the first thing to do is to
  // connect an assistant.
  const fallback = leadCount === 0 && connections.length === 0 ? "connexions" : "pistes";
  const openTab = tab && TABS.includes(tab) ? tab : fallback;

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Agent IA</h1>
        <McpMonitor summary={summary} />
      </div>

      {/* Keyed on the tab so a link to ?tab=… switches it on a client
          navigation too: Radix only reads defaultValue when it mounts. */}
      <Tabs key={openTab} defaultValue={openTab}>
        <TabsList>
          <TabsTrigger value="pistes">
            Pistes <span className="tabular-nums text-subtle-foreground">{leadCount}</span>
          </TabsTrigger>
          <TabsTrigger value="connexions">
            Connexions <span className="tabular-nums text-subtle-foreground">{connections.length}</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="pistes">
          <InboxView advertisedLeads={advertisedLeads} spontaneousLeads={spontaneousLeads} />
        </TabsContent>
        <TabsContent value="connexions">
          <AgentConnections connections={connections} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
