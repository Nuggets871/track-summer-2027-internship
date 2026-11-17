import { getOpportunities } from "@/lib/data/applications";
import { ensureApplicationPipelineStages } from "@/lib/data/pipeline-stages";
import { OpportunitiesTable } from "@/components/opportunities/opportunities-table";
import { OpportunitiesCsvActions } from "@/components/opportunities/opportunities-csv-actions";

export const metadata = { title: "Opportunités" };

export default async function OpportunitiesPage() {
  const [opportunities, stages] = await Promise.all([
    getOpportunities(),
    ensureApplicationPipelineStages(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">
          Opportunités
          <span className="ml-2 align-middle text-[13px] font-medium text-muted-foreground">
            {opportunities.length}
          </span>
        </h1>
        <OpportunitiesCsvActions />
      </div>
      <OpportunitiesTable opportunities={opportunities} stages={stages} />
    </div>
  );
}
