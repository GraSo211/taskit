import { EventGrid, type EventViewModel } from "./EventGrid";
import type { EventDayOutcome } from "@/lib/event-logic";

export function EventCard({ event, onEdit, onDelete, onOutcome }: { event: EventViewModel; onEdit: () => void; onDelete: () => void; onOutcome: (taskId: string, dateKey: string, outcome: EventDayOutcome | null) => void }) {
  const completed = event.days.filter((day) => day.status === "COMPLETED").length;
  const failed = event.days.filter((day) => day.status === "FAILED").length;
  const progress = Math.round((completed / event.duration) * 100);
  const isComplete = completed === event.duration;
  const status = failed ? "Con fallos" : isComplete ? "Completado" : "En curso";
  const statusClass = failed ? "vw-event-status-failed" : isComplete ? "vw-event-status-completed" : "vw-event-status-pending";
  return <article className="ui-card vw-event-card">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="vw-event-meta"><span className="ui-chip">{event.mode === "MANUAL" ? "Manual" : "Automático"}</span><span>{event.failurePolicy === "STOP" ? "Termina ante fallo" : "Continúa ante fallo"}</span></p>
        <h2 className="display-type mt-3 break-words text-xl text-[color:var(--text-primary)] sm:text-2xl">{event.title}</h2>
        {event.description && <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-secondary)]">{event.description}</p>}
      </div>
      <span className={`ui-chip vw-event-status ${statusClass}`}>{status}</span>
    </header>
    <div className="vw-event-progress">
      <div className="flex justify-between gap-3 tabular-nums"><span>{completed}/{event.duration} días</span><span>{progress}%</span></div>
      <div className="vw-event-progress-track mt-2"><span style={{ width: `${progress}%` }} /></div>
    </div>
    <EventGrid event={event} onOutcome={onOutcome} />
    <div className="vw-event-actions">
      <button type="button" className="ui-button-ghost" onClick={onEdit}>Editar</button>
      <button type="button" className="ui-button-ghost vw-danger-action" onClick={onDelete}>Mover al historial</button>
    </div>
  </article>;
}
