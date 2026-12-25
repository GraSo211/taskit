"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCalendar, IconGrid, IconHistory, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import { weekdayOfDateKey } from "@/lib/task-time";
import type { YearDay, YearSummary } from "@/lib/year-logic";
import "./year.css";

const things = (count: number) => count === 0 ? "nada completado" : count === 1 ? "1 completada" : `${count} completadas`;
const format = (dateKey: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));
const fullDay = (dateKey: string) => format(dateKey, { weekday: "long", day: "numeric", month: "long" });

export default function YearClient({ data }: { data: { user: { name: string }; summary: YearSummary } }) {
  const router = useRouter();
  const { year, todayKey, days, months, total, activeDays } = data.summary;
  const isCurrent = todayKey.startsWith(`${year}-`);
  const lastIndex = isCurrent ? days.findIndex((day) => day.dateKey === todayKey) : days.length - 1;
  const [selected, setSelected] = useState(lastIndex);
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const offset = (weekdayOfDateKey(days[0].dateKey) + 6) % 7;
  const day = days[selected];

  // On a phone the year is wider than the screen: start where there is something to see.
  useEffect(() => {
    const scroller = scrollRef.current;
    const cell = gridRef.current?.children[lastIndex] as HTMLElement | undefined;
    if (scroller && cell) scroller.scrollLeft = cell.offsetLeft - scroller.clientWidth * 0.75;
  }, [lastIndex]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key];
    const target = event.key === "Home" ? 0 : event.key === "End" ? lastIndex : step === undefined ? null : selected + step;
    if (target === null) return;
    event.preventDefault();
    const next = Math.min(lastIndex, Math.max(0, target));
    setSelected(next);
    (gridRef.current?.children[next] as HTMLElement | undefined)?.focus();
  }

  const navItems = [
    { label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> },
    { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Año", href: "/year", active: true, icon: <IconGrid className="size-5" /> },
    { label: "Proyectos", href: "/projects", active: false, icon: <IconTarget className="size-5" /> },
    { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> },
    { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> },
  ];
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }

  return <DashboardShell userName={data.user.name} navItems={navItems} onSignOut={logout} heading="Tu año"
    description="Un cuadro por día. Cuanto más intenso, más completaste.">
    <section className="yr" aria-labelledby="yr-title">
      <header className="yr-header">
        <h2 id="yr-title">{year}</h2>
        <p>{total === 0 ? "Todavía no hay nada completado." : `${things(total)} en ${activeDays} ${activeDays === 1 ? "día" : "días"}`}</p>
        <nav className="yr-nav" aria-label="Elegir año">
          <Link href={`/year?year=${year - 1}`} aria-label={`Ver ${year - 1}`}>‹</Link>
          {!isCurrent && <Link href={`/year?year=${year + 1}`} aria-label={`Ver ${year + 1}`}>›</Link>}
        </nav>
      </header>

      <div className="yr-panel">
        <div className="yr-scroll" ref={scrollRef}>
          <div className="yr-months" aria-hidden="true">
            {months.map(({ month }) => {
              const first = days.findIndex((item) => Number(item.dateKey.slice(5, 7)) === month);
              return <span key={month} style={{ gridColumnStart: Math.floor((first + offset) / 7) + 1 }}>{format(days[first].dateKey, { month: "short" })}</span>;
            })}
          </div>
          <div className="yr-grid" ref={gridRef} role="group" aria-label={`Días de ${year}. Usa las flechas para recorrerlos.`} onKeyDown={onKeyDown}>
            {days.map((item, index) => <Cell key={item.dateKey} day={item} index={index} row={index === 0 ? offset + 1 : undefined}
              future={index > lastIndex} selected={index === selected} onSelect={setSelected} />)}
          </div>
        </div>
        <div className="yr-foot">
          <p aria-live="polite"><strong>{capitalize(fullDay(day.dateKey))}</strong>: {things(day.count)}. <Link href={`/daily?date=${day.dateKey}`}>Ver ese día</Link></p>
          <p className="yr-legend"><span>Menos</span>{[0, 1, 2, 3, 4].map((level) => <i key={level} data-level={level} aria-hidden="true" />)}<span>Más</span></p>
        </div>
      </div>

      <table className="yr-table">
        <caption>Mes a mes</caption>
        <thead><tr><th scope="col">Mes</th><th scope="col">Completadas</th><th scope="col">Días con algo hecho</th></tr></thead>
        <tbody>
          {months.filter(({ month }) => !isCurrent || month <= Number(todayKey.slice(5, 7))).map((month) => <tr key={month.month}>
            <th scope="row">{capitalize(format(`${year}-${String(month.month).padStart(2, "0")}-01`, { month: "long" }))}</th>
            <td>{month.total}</td><td>{month.activeDays}</td>
          </tr>)}
        </tbody>
      </table>
      <p className="yr-note">Cuenta rutinas diarias, tareas rápidas y días de eventos marcados. Las metas semanales no tienen un día concreto, así que no aparecen.</p>
    </section>
  </DashboardShell>;
}

function Cell({ day, index, row, future, selected, onSelect }: {
  day: YearDay; index: number; row?: number; future: boolean; selected: boolean; onSelect: (index: number) => void;
}) {
  const label = `${fullDay(day.dateKey)}: ${things(day.count)}`;
  return <button type="button" data-level={day.level} disabled={future} tabIndex={selected ? 0 : -1} aria-pressed={selected}
    aria-label={label} title={future ? undefined : label} style={row ? { gridRowStart: row } : undefined} onClick={() => onSelect(index)} />;
}

function capitalize(text: string) { return text.charAt(0).toUpperCase() + text.slice(1); }
