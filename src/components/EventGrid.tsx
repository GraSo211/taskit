import type { EventDayStatus, EventMode, EventDayOutcome } from "@/lib/event-logic";
import { EventCell } from "./EventCell";

export type EventViewModel = { id: string; title: string; description: string | null; type: "EVENT"; mode: EventMode; duration: number; failurePolicy: "STOP" | "CONTINUE"; timezone: string; startDate: string; todayKey: string; days: Array<{ dateKey: string; status: EventDayStatus; outcome: EventDayOutcome | null }> };

function shortDate(dateKey: string) { return new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric" }).format(new Date(`${dateKey}T12:00:00`)).replace(".", ""); }

export function EventGrid({ event, onOutcome }: { event: EventViewModel; onOutcome: (taskId: string, dateKey: string, outcome: EventDayOutcome | null) => void }) {
  const dayColumn = event.mode === "MANUAL" ? "5.75rem" : "2.75rem";
  return <div className="vw-grid-scroll mt-5 pb-2 outline-offset-4" data-lenis-prevent tabIndex={0} aria-label={`Cronograma de ${event.title}. Desliza horizontalmente para ver todos los días.`}>
    <div className="grid min-w-max gap-1" style={{ gridTemplateColumns: `6.5rem repeat(${event.days.length}, minmax(${dayColumn}, 1fr))` }} role="grid" aria-label={`Días del evento ${event.title}`}>
      <div className="flex items-end pb-2 text-xs text-[color:var(--text-muted)]" aria-hidden="true">Día</div>
      {event.days.map((day) => <div className={`vw-day-header flex min-h-11 flex-col items-center justify-center text-center text-xs capitalize leading-tight text-[color:var(--text-muted)] ${day.dateKey === event.todayKey ? "vw-day-header-today" : ""}`} role="columnheader" key={day.dateKey}>{shortDate(day.dateKey)}{day.dateKey === event.todayKey && <strong className="mt-1 text-[10px] font-semibold uppercase tracking-[.08em]">Hoy</strong>}</div>)}
      <div className="flex min-h-11 items-center overflow-hidden pr-2 text-xs text-[color:var(--text-secondary)]" role="rowheader" title={event.title}><span className="truncate">{event.title}</span></div>
      {event.days.map((day) => <EventCell key={day.dateKey} taskId={event.id} todayKey={event.todayKey} mode={event.mode} {...day} onOutcome={onOutcome} />)}
    </div>
  </div>;
}
