import { EventGrid, type EventViewModel } from "./EventGrid";
import type { EventDayOutcome } from "@/lib/event-logic";

export function EventCard({ event, onEdit, onDelete, onOutcome }: { event: EventViewModel; onEdit: () => void; onDelete: () => void; onOutcome: (taskId: string, dateKey: string, outcome: EventDayOutcome | null) => void }) {
  const completed = event.days.filter((day) => day.status === "COMPLETED").length;
  const failed = event.days.filter((day) => day.status === "FAILED").length;
  const progress = Math.round((completed / event.duration) * 100);
  const isComplete = completed === event.duration;
  const status = failed ? "Con fallos" : isComplete ? "Completado" : "En curso";
  return <article className="min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] p-4 shadow-[var(--shadow-card)] sm:p-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-[.12em] text-[color:var(--text-muted)]">{event.mode === "MANUAL" ? "Manual" : "Automático"} <span aria-hidden="true">·</span> {event.failurePolicy === "STOP" ? "Termina ante fallo" : "Continúa ante fallo"}</p>
        <h2 className="display-type mt-2 break-words text-2xl text-[color:var(--text-primary)] sm:text-3xl">{event.title}</h2>
        {event.description && <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-secondary)]">{event.description}</p>}
      </div>
      <span className={`inline-flex min-h-8 w-fit shrink-0 items-center rounded-full border px-3 text-xs font-medium ${failed ? "border-[color:var(--danger)]/40 text-[color:var(--danger)]" : isComplete ? "border-[color:var(--secondary)]/40 text-[color:var(--secondary)]" : "border-[color:var(--warm)]/40 text-[color:var(--warm)]"}`}>{status}</span>
    </header>
    <div className="mt-6 text-xs text-[color:var(--text-secondary)]">
      <div className="flex justify-between gap-3 tabular-nums"><span>{completed}/{event.duration} días</span><span>{progress}%</span></div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-[color:var(--canvas-raised)]"><span className="block h-full rounded-full bg-[color:var(--accent)] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress}%` }} /></div>
    </div>
    <EventGrid event={event} onOutcome={onOutcome} />
    <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[color:var(--line)] pt-3">
      <button type="button" className="ghost-link min-h-11 rounded-full px-4 text-sm transition-colors hover:bg-[color:var(--surface-raised)]" onClick={onEdit}>Editar</button>
      <button type="button" className="min-h-11 rounded-full px-4 text-sm text-[color:var(--danger)] transition-colors hover:bg-[color:var(--surface-raised)]" onClick={onDelete}>Eliminar</button>
    </div>
  </article>;
}
