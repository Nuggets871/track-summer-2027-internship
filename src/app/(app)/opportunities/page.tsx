import { CalendarDays, List } from "lucide-react";
import { getOpportunities } from "@/lib/data/applications";
import { getCalendarEvents } from "@/lib/data/calendar";
import { ensureApplicationPipelineStages } from "@/lib/data/pipeline-stages";
import { OpportunitiesTable } from "@/components/opportunities/opportunities-table";
import { OpportunitiesCsvActions } from "@/components/opportunities/opportunities-csv-actions";
import { MonthCalendar, type CalendarEventDto } from "@/components/calendar/month-calendar";
import { SegmentedControl } from "@/components/ui/segmented-control";

export const metadata = { title: "Candidatures" };

const VIEWS = [
  { value: "list", label: "Liste", href: "/opportunities", icon: List },
  { value: "calendar", label: "Calendrier", href: "/opportunities?view=calendar", icon: CalendarDays },
] as const;

/** The tracked applications, as a list to work through or as the month of
 * their dates (deadlines, next actions, sendings). */
export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view: requested } = await searchParams;
  const view = requested === "calendar" ? "calendar" : "list";
  const [opportunities, stages, events] = await Promise.all([
    getOpportunities(),
    ensureApplicationPipelineStages(),
    view === "calendar" ? getCalendarEvents() : Promise.resolve([]),
  ]);
  const calendarEvents: CalendarEventDto[] = events.map((event) => ({ ...event, date: event.date.toISOString() }));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-2xl font-bold tracking-tight">
            Candidatures
            <span className="ml-2 align-middle text-[13px] font-medium text-muted-foreground">{opportunities.length}</span>
          </h1>
          <SegmentedControl label="Affichage" options={VIEWS} value={view} />
        </div>
        <OpportunitiesCsvActions />
      </div>
      {view === "calendar" ? <MonthCalendar events={calendarEvents} /> : <OpportunitiesTable opportunities={opportunities} stages={stages} />}
    </div>
  );
}
