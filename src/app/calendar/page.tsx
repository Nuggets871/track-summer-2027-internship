import { Download } from "lucide-react";
import { getActivityFeed } from "@/lib/data/activity";
import { ActivityHeatmap } from "@/components/calendar/activity-heatmap";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Calendrier" };

export default async function CalendarPage() {
  const entries = await getActivityFeed();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Calendrier</h1>
          <p className="text-sm text-muted-foreground">Ton activité, jour par jour.</p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <a href="/api/calendar/ics" download>
            <Download className="size-3.5" /> Export .ics
          </a>
        </Button>
      </div>

      <ActivityHeatmap entries={entries} />
    </div>
  );
}
