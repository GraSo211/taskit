"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { restoreTask } from "@/app/actions/tasks";
import { DashboardShell } from "@/components/DashboardShell";
import { signOut } from "@/lib/auth-client";
import type { HistoryItem } from "@/lib/dal";
import "@/app/views.css";

type HistoryData = { user: { name: string; email: string }; history: HistoryItem[] };

export default function HistoryClient({ data }: { data: HistoryData }) {
  const router = useRouter(); const [message, setMessage] = useState(""); const [busyId, setBusyId] = useState<string | null>(null);
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }
  async function restore(item: HistoryItem) { setMessage(""); setBusyId(item.id); try { await restoreTask({ taskId: item.id }); router.refresh(); } catch { setMessage("No pudimos restaurar el elemento. Inténtalo de nuevo."); } finally { setBusyId(null); } }
  return <DashboardShell userName={data.user.name} onSignOut={logout} heading="Historial" description="Proyectos y eventos apartados. Restáuralos cuando quieras retomarlos.">
    <section className="vw-history ui-enter" aria-label="Apartados">
      {message && <p className="vw-state-message" role="alert">{message}</p>}
      {data.history.length ? <ul className="grid gap-3">{data.history.map((item) => <li key={item.id}>
        <article className="ui-card vw-history-card">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="vw-history-meta"><span className="ui-chip ui-chip-accent">{item.kind === "PROJECT" ? "Proyecto" : "Evento"}</span></div>
              <h3 className="mt-3 break-words text-lg font-semibold text-[color:var(--text-primary)]">{item.title}</h3>
              {item.description && <p className="mt-1 text-sm leading-6 text-[color:var(--text-secondary)]">{item.description}</p>}
              <hr className="ui-divider my-4" />
              <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs leading-6 text-[color:var(--text-muted)]"><span>Inicio: <time dateTime={item.startDate} className="text-[color:var(--text-secondary)]">{readableDate(item.startDate)}</time></span><span>Apartado: <time dateTime={item.deletedAt} className="text-[color:var(--text-secondary)]">{readableDateTime(item.deletedAt)}</time></span></p>
            </div>
            <button type="button" disabled={busyId === item.id} aria-label={`Restaurar ${item.title}`} onClick={() => void restore(item)} className="ui-button shrink-0 self-start disabled:cursor-wait disabled:opacity-50">Restaurar</button>
          </div>
        </article>
      </li>)}</ul> : <div className="ui-card vw-history-empty"><p>Aquí quedan los proyectos y eventos que quites, por si los quieres de vuelta. Por ahora no hay ninguno.</p></div>}
    </section>
  </DashboardShell>;
}

function readableDate(dateKey: string) { return new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${dateKey}T12:00:00`)); }
function readableDateTime(iso: string) { return new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); }
