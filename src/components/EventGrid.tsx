import { IconCheck, IconStar } from "@/components/icons";
import type { EventDayStatus, EventMode, EventDayOutcome } from "@/lib/event-logic";

export type EventViewModel = { id: string; title: string; description: string | null; type: "EVENT"; mode: EventMode; duration: number; failurePolicy: "STOP" | "CONTINUE"; timezone: string; startDate: string; todayKey: string; days: Array<{ dateKey: string; status: EventDayStatus; outcome: EventDayOutcome | null }> };

type Mark = (taskId: string, dateKey: string, outcome: EventDayOutcome | null) => void;
const statusText: Record<EventDayStatus, string> = { UPCOMING: "todavía no llega", PENDING: "sin marcar", COMPLETED: "cumplido", FAILED: "no salió", BLOCKED: "ya no cuenta" };
const format = (dateKey: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));

/** One stamp per day, as on a loyalty card. */
export function EventGrid({ event, onOutcome }: { event: EventViewModel; onOutcome: Mark }) {
  return <ol className="ev-days" aria-label={`Días de ${event.title}`}>
    {event.days.map((day) => <Day key={day.dateKey} event={event} day={day} onOutcome={onOutcome} />)}
  </ol>;
}

function Day({ event, day: { dateKey, status, outcome }, onOutcome }: { event: EventViewModel; day: EventViewModel["days"][number]; onOutcome: Mark }) {
  const isToday = dateKey === event.todayKey;
  const editable = dateKey <= event.todayKey && status !== "BLOCKED" && status !== "UPCOMING";
  const automatic = event.mode === "AUTOMATIC";
  const name = format(dateKey, { weekday: "long", day: "numeric", month: "long" });
  const done = status === "COMPLETED";
  const failed = status === "FAILED";
  const stamp = <>{done ? <IconStar className="size-6" /> : failed ? <span aria-hidden="true">✕</span> : <span aria-hidden="true">{Number(dateKey.slice(8))}</span>}</>;
  return <li className="ev-day" data-status={status} data-today={isToday} aria-current={isToday ? "date" : undefined}>
    <span className="ev-name" aria-hidden="true">{isToday ? "Hoy" : `${format(dateKey, { weekday: "short" })} ${Number(dateKey.slice(8))}`}</span>
    {editable && !automatic
      ? <button type="button" className="ev-stamp" aria-pressed={done} aria-label={`${name}: ${statusText[status]}. ${done ? "Quitar el sello" : "Marcar como cumplido"}`}
        onClick={() => onOutcome(event.id, dateKey, outcome === "COMPLETED" ? null : "COMPLETED")}>{stamp}</button>
      : <span className="ev-stamp" role="img" aria-label={`${name}: ${statusText[status]}`}>{stamp}</span>}
    {/* A past manual day counts as missed with or without a mark, so there is nothing to undo there: only its stamp can change it. */}
    {editable && (!failed || automatic || isToday) && <button type="button" className="ev-miss" aria-pressed={failed} aria-label={failed ? `Quitar el fallo del ${name}` : `Marcar que no salió el ${name}`}
      onClick={() => onOutcome(event.id, dateKey, failed ? null : "FAILED")}>{failed ? <><IconCheck className="size-3" />Deshacer</> : "No salió"}</button>}
  </li>;
}
