import { EventGrid, type EventViewModel } from "./EventGrid";
import type { EventDayOutcome } from "@/lib/event-logic";
import "./events.css";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function EventCard({ event, onEdit, onDelete, onOutcome }: { event: EventViewModel; onEdit: () => void; onDelete: () => void; onOutcome: (taskId: string, dateKey: string, outcome: EventDayOutcome | null) => void }) {
  const completed = event.days.filter((day) => day.status === "COMPLETED").length;
  const failed = event.days.filter((day) => day.status === "FAILED").length;
  const left = event.days.filter((day) => day.status === "PENDING" || day.status === "UPCOMING").length;
  const isComplete = completed === event.duration;
  return <article className="ev" data-find={event.id} data-complete={isComplete}>
    <header>
      <div>
        <h3>{event.title}</h3>
        {event.description && <p>{event.description}</p>}
        <p>{[event.mode === "AUTOMATIC" && "Los días se cumplen solos", event.failurePolicy === "STOP" ? "Termina si un día no sale" : "Sigue aunque un día no salga"].filter(Boolean).join(". ")}.</p>
      </div>
      <p className="ev-count"><strong>{completed}</strong> de {event.duration}</p>
    </header>
    <EventGrid event={event} onOutcome={onOutcome} />
    <footer>
      <p>{isComplete ? "¡Completo!" : [left > 0 && `Quedan ${plural(left, "día", "días")}`, failed > 0 && `${plural(failed, "no salió", "no salieron")}`].filter(Boolean).join(", ") || "Terminado"}</p>
      <button type="button" className="ui-button-ghost" onClick={onEdit} aria-label={`Editar ${event.title}`}>Editar</button>
      <button type="button" className="ui-button-ghost" onClick={onDelete} aria-label={`Mover ${event.title} al historial`}>Al historial</button>
    </footer>
  </article>;
}
