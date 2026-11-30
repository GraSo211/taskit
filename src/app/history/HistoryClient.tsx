"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { restoreTask } from "@/app/actions/tasks";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCalendar, IconHistory, IconHome, IconWallet } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import type { HistoryItem } from "@/lib/dal";

type HistoryData = { user: { name: string; email: string }; history: HistoryItem[] };

export default function HistoryClient({ data }: { data: HistoryData }) {
  const router = useRouter(); const [message, setMessage] = useState(""); const [busyId, setBusyId] = useState<string | null>(null);
  const navItems = [{ label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> }, { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> }, { label: "Historial", href: "/history", active: true, icon: <IconHistory className="size-5" /> }];
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }
  async function restore(item: HistoryItem) { setMessage(""); setBusyId(item.id); try { await restoreTask({ taskId: item.id }); router.refresh(); } catch { setMessage("No pudimos restaurar el elemento. Inténtalo de nuevo."); } finally { setBusyId(null); } }
  return <DashboardShell userName={data.user.name} navItems={navItems} onSignOut={logout} heading="Puedes recuperarlos" description="Proyectos y eventos que eliminaste. Restáuralos cuando quieras retomarlos.">
    {message && <p className="mb-6 rounded-[var(--radius-sm)] border border-[color:var(--danger)]/40 bg-[color:var(--surface)] px-4 py-3 text-sm text-[color:var(--danger)]" role="alert">{message}</p>}
    <section aria-labelledby="history-title">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--secondary)]">Tu historial</p><h2 id="history-title" className="display-type mt-3 text-4xl text-[color:var(--text-primary)] sm:text-5xl">Eliminados recientemente</h2><p className="mt-3 max-w-xl text-sm leading-7 text-[color:var(--text-secondary)] sm:text-base">Los proyectos y eventos que apartaste siguen aquí, listos para volver.</p></div>
        <span className="text-sm tabular-nums text-[color:var(--accent-soft)]">{data.history.length} {data.history.length === 1 ? "elemento" : "elementos"}</span>
      </div>
      {data.history.length ? <ul className="mt-8 space-y-5">{data.history.map((item) => <li key={item.id}>
        <article className="rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--secondary)]">{item.kind === "PROJECT" ? "Proyecto" : "Evento"}</p>
              <h3 className="mt-2 break-words text-lg text-[color:var(--text-primary)]">{item.title}</h3>
              {item.description && <p className="mt-1 text-sm leading-6 text-[color:var(--text-secondary)]">{item.description}</p>}
              <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-6 text-[color:var(--text-muted)]"><span>Inicio: <time dateTime={item.startDate} className="text-[color:var(--text-secondary)]">{readableDate(item.startDate)}</time></span><span>Eliminado: <time dateTime={item.deletedAt} className="text-[color:var(--text-secondary)]">{readableDateTime(item.deletedAt)}</time></span></p>
            </div>
            <button type="button" disabled={busyId === item.id} aria-label={`Restaurar ${item.title}`} onClick={() => void restore(item)} className="iris-button min-h-11 shrink-0 self-start px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40">Restaurar</button>
          </div>
        </article>
      </li>)}</ul> : <p className="mt-8 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] px-5 py-7 text-sm leading-7 text-[color:var(--text-secondary)]">Aún no has eliminado proyectos ni eventos.</p>}
    </section>
  </DashboardShell>;
}

function readableDate(dateKey: string) { return new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${dateKey}T12:00:00`)); }
function readableDateTime(iso: string) { return new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); }
