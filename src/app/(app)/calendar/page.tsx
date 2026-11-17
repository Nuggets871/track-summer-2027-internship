import { Download } from "lucide-react";
import { getActivityFeed } from "@/lib/data/activity";
import { getProgress } from "@/lib/data/progress";
import { ActivityHeatmap } from "@/components/calendar/activity-heatmap";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Calendrier" };

export default async function CalendarPage() {
  const [entries, progress] = await Promise.all([getActivityFeed(), getProgress()]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Calendrier</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" asChild>
            <a href="/api/exports/pdf?kind=planning">
              <Download className="size-4" /> Semaine en PDF
            </a>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <a href="/api/exports/excel">
              <Download className="size-4" /> Excel
            </a>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <a href="/api/calendar/ics" download>
              <Download className="size-4" /> .ics
            </a>
          </Button>
        </div>
      </div>

      <ActivityHeatmap
        entries={entries}
        progress={{
          current: progress.streak.current,
          longest: progress.streak.longest,
          activeDays: progress.streak.activeDays,
        }}
      />
    </div>
  );
}
