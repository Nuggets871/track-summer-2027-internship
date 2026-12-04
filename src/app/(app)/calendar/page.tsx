import { getCalendarEvents } from "@/lib/data/calendar";
import { MonthCalendar, type CalendarEventDto } from "@/components/calendar/month-calendar";
import { ExportMenu } from "@/components/calendar/export-menu";

export const metadata = { title: "Calendrier" };

export default async function CalendarPage() {
  const events = await getCalendarEvents();
  const dto: CalendarEventDto[] = events.map((event) => ({ ...event, date: event.date.toISOString() }));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendrier</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Deadlines, relances et envois.</p>
        </div>
        <ExportMenu />
      </div>

      <MonthCalendar events={dto} />
    </div>
  );
}
