import { getAdvertisedLeads, getSpontaneousLeads } from "@/lib/data/leads";
import { getMcpConnections, getMcpSummary } from "@/lib/data/mcp";
import { InboxView } from "@/components/inbox/inbox-view";
import { McpMonitor } from "@/components/inbox/mcp-monitor";
import { AgentConnections } from "@/components/inbox/agent-connections";
import { McpHistory } from "@/components/inbox/mcp-history";
import { getMcpHistory } from "@/lib/mcp/change-log";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Agent IA" };

const TABS = ["pistes", "connexions", "historique"];

/**
 * The assistant working for the student, in one place: what it brought in to
 * sort, the connections that let it in, and what it changed.
 */
export default async function AgentPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [advertisedLeads, spontaneousLeads, summary, connections, history, { tab }] = await Promise.all([
    getAdvertisedLeads(),
    getSpontaneousLeads(),
    getMcpSummary(),
    getMcpConnections(),
    getMcpHistory(),
    searchParams,
  ]);
  const leadCount = advertisedLeads.length + spontaneousLeads.length;
  // Nothing to sort and nothing connected yet: the first thing to do is to
  // connect an assistant.
  const fallback = leadCount === 0 && connections.length === 0 ? "connexions" : "pistes";
  const openTab = tab && TABS.includes(tab) ? tab : fallback;

  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader title="Agent IA" meta={<McpMonitor summary={summary} />} />

      {/* Keyed on the tab asked in the link, so a link to ?tab=… switches it
          on a client navigation too: Radix only reads defaultValue when it
          mounts. Not on the fallback: the first connection flips it to
          "pistes", and a remount would close the window showing its key. */}
      <Tabs key={tab && TABS.includes(tab) ? tab : "default"} defaultValue={openTab}>
        <TabsList>
          <TabsTrigger value="pistes">
            Pistes <span className="tabular-nums text-subtle-foreground">{leadCount}</span>
          </TabsTrigger>
          <TabsTrigger value="connexions">
            Connexions <span className="tabular-nums text-subtle-foreground">{connections.length}</span>
          </TabsTrigger>
          {(connections.length > 0 || history.length > 0) && <TabsTrigger value="historique">Historique</TabsTrigger>}
        </TabsList>
        <TabsContent value="pistes" className="mt-5">
          <InboxView advertisedLeads={advertisedLeads} spontaneousLeads={spontaneousLeads} />
        </TabsContent>
        <TabsContent value="connexions" className="mt-5">
          <AgentConnections connections={connections} />
        </TabsContent>
        <TabsContent value="historique" className="mt-5">
          <McpHistory sessions={history} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
