import Link from "next/link";
import type { DashboardData, DashboardTask } from "@/lib/dashboard-types";
import { recentDays, recentTotals } from "@/lib/today-logic";

const format = (dateKey: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));

export function HeroCard({ dateKey, done, total, next }: {
  dateKey: string | null; done: number; total: number; next: { title: string; time: string | null } | null;
}) {
  const share = total ? done / total : 0;
  return <section className="bt bt-hero" aria-label="Resumen de hoy">
    <div className="bt-date">
      {dateKey && <p>
        <span>{format(dateKey, { weekday: "long" })}</span>
        <strong>{Number(dateKey.slice(8))}</strong>
        <span>{format(dateKey, { month: "long" })}</span>
      </p>}
    </div>
    {total > 0 && <div className="bt-ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="43" />
        <circle className="bt-ring-value" cx="50" cy="50" r="43" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - share * 100} data-empty={done === 0} />
      </svg>
      <p aria-live="polite"><strong>{done}<small>/{total}</small></strong><span>{done === 1 ? "hecha" : "hechas"}</span></p>
    </div>}
    <p className="bt-next">{next
      ? <>Lo siguiente: <strong>{next.title}</strong> a las {next.time}</>
      : total > 0 && done === total ? "Todo hecho por hoy."
        : total === 0 ? "Un día en blanco. Apunta lo primero que quieras hacer." : "Sin más horas marcadas. Elige por dónde seguir."}</p>
  </section>;
}

export function RhythmCard({ tasks }: { tasks: DashboardTask[] }) {
  const days = recentTotals(tasks);
  if (!days.length) return null;
  const done = days.reduce((sum, day) => sum + day.done, 0);
  return <section className="bt" aria-labelledby="bt-rhythm">
    <header className="bt-head"><h2 id="bt-rhythm">Últimos 7 días</h2><Link href="/year">Ver el año</Link></header>
    <p className="bt-figure"><strong>{done}</strong> {done === 1 ? "rutina cumplida" : "rutinas cumplidas"}</p>
    <ol className="bt-bars">{days.map((day) => <li key={day.dateKey} title={`${format(day.dateKey, { weekday: "long", day: "numeric" })}: ${day.done} de ${day.due}`}>
      <span className="bt-bar" aria-hidden="true"><i style={{ height: `${day.due ? (day.done / day.due) * 100 : 0}%` }} /></span>
      <span aria-hidden="true">{format(day.dateKey, { weekday: "narrow" })}</span>
      <span className="sr-only">{format(day.dateKey, { weekday: "long" })}: {day.done} de {day.due}</span>
    </li>)}</ol>
  </section>;
}

export function RoutinesCard({ tasks, onEdit }: { tasks: DashboardTask[]; onEdit: (task: DashboardTask) => void }) {
  const daily = tasks.filter((task) => task.frequency === "DAILY");
  if (!daily.length) return null;
  return <section className="bt" aria-labelledby="bt-routines">
    <header className="bt-head"><h2 id="bt-routines">Constancia</h2><Link href="/daily">Ver rutinas</Link></header>
    <ul className="bt-routines">{daily.map((task) => {
      const days = recentDays(task);
      const due = days.filter((day) => day.state !== "off");
      const done = due.filter((day) => day.state === "done").length;
      return <li key={task.id}>
        <button type="button" onClick={() => onEdit(task)} title="Editar">{task.title}</button>
        <span className="bt-dots" aria-hidden="true">{days.map((day) => <i key={day.dateKey} data-state={day.state} />)}</span>
        <span className="bt-count"><span className="sr-only">En los últimos 7 días: </span>{done} de {due.length}</span>
      </li>;
    })}</ul>
  </section>;
}

export function EventCard({ events, todayKey }: { events: DashboardData["events"]; todayKey: string | null }) {
  const upcoming = events
    .flatMap((event) => event.days
      .filter((day) => day.dateKey >= event.todayKey && (day.status === "PENDING" || day.status === "UPCOMING"))
      .slice(0, 1).map((day) => ({ event, dateKey: day.dateKey })))
    .sort((left, right) => left.dateKey.localeCompare(right.dateKey))[0];
  return <Link className="bt bt-link" href="/events">
    <h2>Próximo evento</h2>
    {upcoming ? <>
      <strong>{upcoming.event.title}</strong>
      <span>{upcoming.dateKey === todayKey ? `Hoy, día ${upcoming.event.days.findIndex((day) => day.dateKey === upcoming.dateKey) + 1} de ${upcoming.event.duration}` : format(upcoming.dateKey, { weekday: "long", day: "numeric", month: "long" })}</span>
    </> : <span>Nada a la vista</span>}
  </Link>;
}

export function PaymentsCard({ payments }: { payments: DashboardData["payments"] }) {
  const amount = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(payments.pendingTotal);
  return <Link className="bt bt-link" href="/pagos">
    <h2>Pagos del mes</h2>
    {payments.pendingCount > 0 ? <>
      <strong>{amount}</strong>
      <span>{payments.pendingCount === 1 ? "1 pendiente" : `${payments.pendingCount} pendientes`} de {payments.totalCount}</span>
    </> : <span>{payments.totalCount ? "Todo pagado" : "Sin pagos este mes"}</span>}
  </Link>;
}
