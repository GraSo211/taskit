"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { restoreTask } from "@/app/actions/tasks";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCalendar, IconHistory, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import type { HistoryItem } from "@/lib/dal";
import "@/app/views.css";

type HistoryData = { user: { name: string; email: string }; history: HistoryItem[] };

export default function HistoryClient({ data }: { data: HistoryData }) {
  const router = useRouter(); const [message, setMessage] = useState(""); const [busyId, setBusyId] = useState<string | null>(null);
  const navItems = [{ label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> }, { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Proyectos", href: "/projects", active: false, icon: <IconTarget className="size-5" /> }, { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> }, { label: "Historial", href: "/history", active: true, icon: <IconHistory className="size-5" /> }];
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }
  async function restore(item: HistoryItem) { setMessage(""); setBusyId(item.id); try { await restoreTask({ taskId: item.id }); router.refresh(); } catch { setMessage("No pudimos restaurar el elemento. Inténtalo de nuevo."); } finally { setBusyId(null); } }
  return <DashboardShell userName={data.user.name} navItems={navItems} onSignOut={logout} heading="Historial" description="Proyectos y eventos apartados. Restáuralos cuando quieras retomarlos.">
    <section className="vw-history ui-enter" aria-labelledby="history-title">
      {message && <p className="vw-state-message" role="alert">{message}</p>}
      <div className="vw-section-heading">
        <div><p className="ui-label vw-eyebrow">Tu historial</p><h2 id="history-title">Guardados para después</h2><p>Lo que apartaste sigue aquí, listo para volver.</p></div>
        <span className="ui-chip ui-chip-accent">{data.history.length} {data.history.length === 1 ? "elemento" : "elementos"}</span>
      </div>
      {data.history.length ? <ul className="grid gap-3">{data.history.map((item) => <li key={item.id}>
        <article className="ui-card vw-history-card">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="vw-history-meta"><span className="ui-chip ui-chip-accent">{item.kind === "PROJECT" ? "Proyecto" : "Evento"}</span><span className="ui-chip">En el historial</span></div>
              <h3 className="mt-3 break-words text-lg font-semibold text-[color:var(--text-primary)]">{item.title}</h3>
              {item.description && <p className="mt-1 text-sm leading-6 text-[color:var(--text-secondary)]">{item.description}</p>}
              <hr className="ui-divider my-4" />
              <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs leading-6 text-[color:var(--text-muted)]"><span>Inicio: <time dateTime={item.startDate} className="text-[color:var(--text-secondary)]">{readableDate(item.startDate)}</time></span><span>Apartado: <time dateTime={item.deletedAt} className="text-[color:var(--text-secondary)]">{readableDateTime(item.deletedAt)}</time></span></p>
            </div>
            <button type="button" disabled={busyId === item.id} aria-label={`Restaurar ${item.title}`} onClick={() => void restore(item)} className="ui-button shrink-0 self-start disabled:cursor-wait disabled:opacity-50">Restaurar</button>
          </div>
        </article>
      </li>)}</ul> : <div className="ui-card vw-history-empty"><p className="ui-label">Todo a mano</p><p className="mt-2 text-sm">Aún no has apartado proyectos ni eventos.</p></div>}
    </section>
  </DashboardShell>;
}

function readableDate(dateKey: string) { return new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${dateKey}T12:00:00`)); }
function readableDateTime(iso: string) { return new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); }
