"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createEvent, deleteEvent, setEventDayOutcome, updateEvent } from "@/app/actions/events";
import { DashboardShell } from "@/components/DashboardShell";
import { EventCard } from "@/components/EventCard";
import { EventEditor } from "@/components/EventEditor";
import { EventStatusLegend } from "@/components/EventStatusLegend";
import type { EventDayOutcome } from "@/lib/event-logic";
import type { EventViewModel } from "@/components/EventGrid";
import { IconCalendar, IconHome, IconWallet } from "@/components/icons";
import { IconHistory } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import { nextLocalDateChange } from "@/lib/task-time";

type EventData = { user: { name: string; email: string }; events: EventViewModel[] };
type Filter = "ALL" | "ACTIVE" | "COMPLETED" | "FAILED";

export default function EventsClient({ data }: { data: EventData }) {
  const router = useRouter(); const [editor, setEditor] = useState<EventViewModel | "new" | null>(null); const [filter, setFilter] = useState<Filter>("ALL"); const [message, setMessage] = useState("");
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
  const navItems = [{ label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> }, { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Eventos", href: "/events", active: true, icon: <IconCalendar className="size-5" /> }, { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> }, { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> }];
  function refresh() { setMessage(""); router.refresh(); }
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }
  async function save(values: Record<string, unknown>) { if (editor && editor !== "new") await updateEvent(editor.id, values); else await createEvent(values); setEditor(null); refresh(); }
  async function remove(id: string) { if (!window.confirm("¿Mover este evento al historial? Podrás restaurarlo después.")) return; try { await deleteEvent(id); refresh(); } catch { setMessage("No pudimos eliminar el evento. Inténtalo de nuevo."); } }
  async function mark(taskId: string, dateKey: string, outcome: EventDayOutcome | null) { try { await setEventDayOutcome({ taskId, dateKey, outcome }); refresh(); } catch { setMessage("No puedes editar fechas futuras ni días bloqueados."); } }
  return <DashboardShell userName={data.user.name} navItems={navItems} onCreate={() => setEditor("new")} onSignOut={logout} createLabel="Nuevo evento" heading="Eventos que toman forma" description="Sigue un recorrido día a día, con claridad sobre lo que viene después.">
    {message && <p className="mb-6 rounded-[var(--radius-sm)] border border-[color:var(--danger)]/40 bg-[color:var(--surface)] px-4 py-3 text-sm text-[color:var(--danger)]" role="alert">{message}</p>}
    <section aria-labelledby="events-title">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--secondary)]">Tu calendario</p>
          <h2 id="events-title" className="display-type mt-3 text-4xl text-[color:var(--text-primary)] sm:text-5xl">Recorridos activos</h2>
          <p className="mt-3 max-w-xl text-sm leading-7 text-[color:var(--text-secondary)] sm:text-base">Cada cuadrado representa un día local de tu evento.</p>
        </div>
        <span className="text-sm tabular-nums text-[color:var(--accent-soft)]">{data.events.length} {data.events.length === 1 ? "evento" : "eventos"}</span>
      </div>
      <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label="Filtrar eventos">
        {([ ["ALL", "Todos"], ["ACTIVE", "En curso"], ["COMPLETED", "Completados"], ["FAILED", "Con fallos"] ] as const).map(([value, label]) => <button key={value} type="button" className={`min-h-11 rounded-full border px-4 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent-soft)] ${filter === value ? "border-[color:var(--accent)] bg-[color:var(--surface-raised)] text-[color:var(--text-primary)]" : "border-[color:var(--line)] bg-transparent text-[color:var(--text-secondary)] hover:border-[color:var(--line-strong)] hover:bg-[color:var(--surface)]"}`} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      <EventStatusLegend />
      <div className="mt-8 space-y-5">
        {events.length ? events.map((event) => <EventCard key={event.id} event={event} onEdit={() => setEditor(event)} onDelete={() => void remove(event.id)} onOutcome={mark} />) : <p className="rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] px-5 py-7 text-sm leading-7 text-[color:var(--text-secondary)]">{filter === "ALL" ? "Aún no tienes eventos. Crea el primero para empezar un recorrido." : "No hay eventos con este estado."}</p>}
      </div>
    </section>{editor && <EventEditor event={editor === "new" ? undefined : editor} onClose={() => setEditor(null)} onSave={save} />}
  </DashboardShell>;
}
