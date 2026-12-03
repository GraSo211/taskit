"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { createEvent, deleteEvent, setEventDayOutcome, updateEvent } from "@/app/actions/events";
import { DashboardShell } from "@/components/DashboardShell";
import { EventCard } from "@/components/EventCard";
import { EventEditor } from "@/components/EventEditor";
import { EventStatusLegend } from "@/components/EventStatusLegend";
import type { EventDayOutcome } from "@/lib/event-logic";
import type { EventViewModel } from "@/components/EventGrid";
import { IconCalendar, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { IconHistory } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import { nextLocalDateChange } from "@/lib/task-time";
import "@/app/views.css";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";

type EventData = { user: { name: string; email: string }; events: EventViewModel[] };
type Filter = "ALL" | "ACTIVE" | "COMPLETED" | "FAILED";

export default function EventsClient({ data }: { data: EventData }) {
  const router = useRouter(); const [editor, setEditor] = useState<EventViewModel | "new" | null>(null); const [filter, setFilter] = useState<Filter>("ALL"); const [message, setMessage] = useState(""); const [pendingDelete, setPendingDelete] = useState<EventViewModel | null>(null); const [removing, setRemoving] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const refreshAtLocalDateChange = () => {
      router.refresh();
      schedule();
    };
    const schedule = () => {
      const nextChange = data.events.reduce((soonest, event) => {
        const change = nextLocalDateChange(event.timezone);
        return change < soonest ? change : soonest;
      }, nextLocalDateChange(data.events[0]?.timezone ?? "UTC"));
      timer = window.setTimeout(refreshAtLocalDateChange, Math.max(250, nextChange.getTime() - Date.now() + 50));
    };
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") router.refresh(); };
    schedule();
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => { if (timer !== undefined) window.clearTimeout(timer); window.removeEventListener("focus", refreshWhenVisible); document.removeEventListener("visibilitychange", refreshWhenVisible); };
  }, [data.events, router]);
  const isActive = (event: EventViewModel) => event.days.some((day) => day.status === "PENDING" || day.status === "UPCOMING");
  const events = data.events.filter((event) => filter === "ALL" || filter === "ACTIVE" && isActive(event) || filter === "COMPLETED" && event.days.length > 0 && event.days.every((day) => day.status === "COMPLETED") || filter === "FAILED" && event.days.some((day) => day.status === "FAILED"));
  const activeEvents = events.filter(isActive);
  const finalizedEvents = events.filter((event) => !isActive(event));
  const navItems = [{ label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> }, { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Proyectos", href: "/projects", active: false, icon: <IconTarget className="size-5" /> }, { label: "Eventos", href: "/events", active: true, icon: <IconCalendar className="size-5" /> }, { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> }, { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> }];
  function refresh() { setMessage(""); router.refresh(); }
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }
  async function save(values: Record<string, unknown>) { if (editor && editor !== "new") await updateEvent(editor.id, values); else await createEvent(values); setEditor(null); refresh(); }
  async function remove() { if (!pendingDelete) return; setMessage(""); setRemoving(true); try { await deleteEvent(pendingDelete.id); setPendingDelete(null); refresh(); } catch { setMessage("No pudimos eliminar el evento. Inténtalo de nuevo."); } finally { setRemoving(false); } }
  async function mark(taskId: string, dateKey: string, outcome: EventDayOutcome | null) { try { await setEventDayOutcome({ taskId, dateKey, outcome }); refresh(); } catch { setMessage("No puedes editar fechas futuras ni días bloqueados."); } }
  const renderEvent = (event: EventViewModel, index: number, finalized = false) => <div className={finalized ? "vw-finalized-event" : "ui-enter"} style={finalized ? undefined : { "--i": index } as CSSProperties} key={event.id}><EventCard event={event} onEdit={() => setEditor(event)} onDelete={() => { setMessage(""); setPendingDelete(event); }} onOutcome={mark} /></div>;
  return <DashboardShell userName={data.user.name} navItems={navItems} onCreate={() => setEditor("new")} onSignOut={logout} createLabel="Nuevo evento" heading="Eventos" description="Sigue cada recorrido día a día, con una vista clara de lo que viene.">
    <section className="vw-events ui-enter" aria-labelledby="events-title">
      {message && !pendingDelete && <p className="vw-state-message" role="alert">{message}</p>}
      <div className="vw-section-heading">
        <div>
          <p className="ui-label vw-eyebrow">Tu calendario</p>
          <h2 id="events-title">Recorridos activos</h2>
          <p>Cada día tiene su estado y su fecha local.</p>
        </div>
        <span className="ui-chip ui-chip-accent">{activeEvents.length} {activeEvents.length === 1 ? "evento" : "eventos"}</span>
      </div>
      <div className="vw-filter" role="group" aria-label="Filtrar eventos">
        {([ ["ALL", "Todos"], ["ACTIVE", "En curso"], ["COMPLETED", "Completados"], ["FAILED", "Con fallos"] ] as const).map(([value, label]) => <button key={value} type="button" className="ui-button-ghost" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      <EventStatusLegend />
      <div className="vw-event-list">
        {activeEvents.map((event, index) => renderEvent(event, index))}
        {events.length === 0 && <p className="ui-card vw-empty">{filter === "ALL" ? "Aún no tienes eventos. Crea el primero para empezar un recorrido." : "No hay eventos con este estado."}</p>}
      </div>
      {finalizedEvents.length > 0 && <section className="vw-finalized-events" aria-labelledby="finalized-events-title">
        <div className="vw-section-heading">
          <div>
            <p className="ui-label vw-eyebrow">Cerrados</p>
            <h2 id="finalized-events-title">Finalizados</h2>
            <p>Ya terminaron; quedan como referencia.</p>
          </div>
          <span className="ui-chip">{finalizedEvents.length} {finalizedEvents.length === 1 ? "evento" : "eventos"}</span>
        </div>
        <div className="vw-event-list vw-finalized-event-list">{finalizedEvents.map((event, index) => renderEvent(event, index, true))}</div>
      </section>}
    </section>
    {editor && <EventEditor event={editor === "new" ? undefined : editor} onClose={() => setEditor(null)} onSave={save} />}
    {pendingDelete && <EventDeleteDialog event={pendingDelete} error={message} busy={removing} onClose={() => setPendingDelete(null)} onConfirm={() => void remove()} />}
  </DashboardShell>;
}

function EventDeleteDialog({ event, error, busy, onClose, onConfirm }: { event: EventViewModel; error: string; busy: boolean; onClose: () => void; onConfirm: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLElement>(onClose, cancelRef);
  return <div className="vw-dialog-backdrop" onMouseDown={(mouseEvent) => { if (mouseEvent.target === mouseEvent.currentTarget && !busy) onClose(); }}>
    <section ref={dialogRef} onKeyDown={onKeyDown} className="vw-dialog vw-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-event-title" aria-describedby="delete-event-description" data-lenis-prevent>
      <p className="ui-label">Mover al historial</p>
      <h2 id="delete-event-title" className="display-type mt-2 text-2xl">¿Apartar este evento?</h2>
      <p id="delete-event-description" className="mt-2 text-sm leading-6 text-[color:var(--text-secondary)]"><strong className="text-[color:var(--text-primary)]">{event.title}</strong> se guardará en el historial y podrás restaurarlo cuando quieras.</p>
      {error && <p className="vw-state-message mt-4" role="alert">{error}</p>}
      <div className="vw-dialog-actions">
        <button ref={cancelRef} type="button" className="ui-button-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
        <button type="button" className="ui-button vw-danger-action" onClick={onConfirm} disabled={busy}>{busy ? "Moviendo…" : "Mover al historial"}</button>
      </div>
    </section>
  </div>;
}
