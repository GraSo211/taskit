"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { signOut } from "@/lib/auth-client";
import { MOOD_LABELS, type DayCheckin } from "@/lib/personal-types";
import { weekdayOfDateKey } from "@/lib/task-time";
import type { YearDay, YearSummary } from "@/lib/year-logic";
import "./year.css";

const things = (count: number) => count === 0 ? "nada completado" : count === 1 ? "1 completada" : `${count} completadas`;
const format = (dateKey: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));
const fullDay = (dateKey: string) => format(dateKey, { weekday: "long", day: "numeric", month: "long" });

export default function YearClient({ data, checkins }: { data: { user: { name: string }; summary: YearSummary }; checkins: DayCheckin[] }) {
  const router = useRouter();
  const { year, todayKey, days, months, total, activeDays } = data.summary;
  const isCurrent = todayKey.startsWith(`${year}-`);
  const lastIndex = isCurrent ? days.findIndex((day) => day.dateKey === todayKey) : days.length - 1;
  const [selected, setSelected] = useState(lastIndex);
  const [view, setView] = useState<"done" | "mood">("done");
  const moods = new Map(checkins.flatMap(({ dateKey, mood }) => mood ? [[dateKey, mood] as const] : []));
  const line = checkins.find((checkin) => checkin.dateKey === days[selected].dateKey)?.line;
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const offset = (weekdayOfDateKey(days[0].dateKey) + 6) % 7;
  const day = days[selected];
  const moodText = (dateKey: string) => { const mood = moods.get(dateKey); return mood ? MOOD_LABELS[mood - 1].toLowerCase() : "sin anotar"; };

  // The months before the first thing done, and those still to come, say nothing.
  const firstMonth = months.find((month) => month.total > 0)?.month ?? 13;
  const lastMonth = isCurrent ? Number(todayKey.slice(5, 7)) : 12;
  const shownMonths = months.filter(({ month }) => month >= firstMonth && month <= lastMonth);
  const best = Math.max(0, ...shownMonths.map((month) => month.total));
  const winners = shownMonths.filter((month) => month.total === best);
  const isBest = (total: number) => shownMonths.length > 1 && winners.length === 1 && total === best;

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

  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }

  return <DashboardShell userName={data.user.name} onSignOut={logout} heading="Tu año"
    description={view === "done" ? "Un cuadro por día. Cuanto más intenso, más completaste." : "Un cuadro por día, con el color de cómo te sentiste."}>
    <section className="yr" aria-labelledby="yr-title">
      <header className="yr-header">
        <h2 id="yr-title">{year}</h2>
        <p>{total === 0 ? "Todavía no hay nada completado." : `${things(total)} en ${activeDays} ${activeDays === 1 ? "día" : "días"}`}</p>
        {moods.size > 0 && <div className="yr-switch" role="group" aria-label="Qué mostrar">
          <button type="button" aria-pressed={view === "done"} onClick={() => setView("done")}>Lo hecho</button>
          <button type="button" aria-pressed={view === "mood"} onClick={() => setView("mood")}>Ánimo</button>
        </div>}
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
            {days.map((item, index) => <Cell key={item.dateKey} day={item} mood={view === "mood" ? moods.get(item.dateKey) ?? 0 : null}
              text={view === "mood" ? moodText(item.dateKey) : things(item.count)} index={index} row={index === 0 ? offset + 1 : undefined}
              future={index > lastIndex} selected={index === selected} onSelect={setSelected} />)}
          </div>
        </div>
        <div className="yr-foot">
          <p aria-live="polite"><strong>{capitalize(fullDay(day.dateKey))}</strong>: {things(day.count)}{moods.has(day.dateKey) && `, ánimo ${moodText(day.dateKey)}`}. <Link href={`/daily?date=${day.dateKey}`}>Ver ese día</Link></p>
          {line && <blockquote className="yr-line">{line}</blockquote>}
          {view === "mood" ? <p className="yr-legend yr-legend-mood">{MOOD_LABELS.map((label, index) => <span key={label}><i data-mood={index + 1} aria-hidden="true" />{label}</span>)}</p>
          : <p className="yr-legend"><span>Menos</span>{[0, 1, 2, 3, 4].map((level) => <i key={level} data-level={level} aria-hidden="true" />)}<span>Más</span></p>}
        </div>
      </div>

      {shownMonths.length > 0 && <section aria-labelledby="yr-months">
        <h2 id="yr-months" className="yr-subtitle">Mes a mes</h2>
        <ul className="yr-bars">{shownMonths.map((month) => <li key={month.month} data-best={isBest(month.total)}>
          <h3>{capitalize(format(`${year}-${String(month.month).padStart(2, "0")}-01`, { month: "long" }))}</h3>
          <i aria-hidden="true"><b style={{ width: `${best ? (month.total / best) * 100 : 0}%` }} /></i>
          <p><strong>{month.total}</strong> en {month.activeDays} {month.activeDays === 1 ? "día" : "días"}{isBest(month.total) && <span>El mejor</span>}</p>
        </li>)}</ul>
      </section>}
      <p className="yr-note">Cuenta rutinas diarias, tareas rápidas y días de eventos marcados. Las metas semanales no tienen un día concreto, así que no aparecen.</p>
    </section>
  </DashboardShell>;
}

function Cell({ day, mood, text, index, row, future, selected, onSelect }: {
  day: YearDay; mood: number | null; text: string; index: number; row?: number; future: boolean; selected: boolean; onSelect: (index: number) => void;
}) {
  const label = `${fullDay(day.dateKey)}: ${text}`;
  return <button type="button" data-level={mood === null ? day.level : 0} data-mood={mood ?? undefined} disabled={future} tabIndex={selected ? 0 : -1} aria-pressed={selected}
    aria-label={label} title={future ? undefined : label} style={row ? { gridRowStart: row } : undefined} onClick={() => onSelect(index)} />;
}

function capitalize(text: string) { return text.charAt(0).toUpperCase() + text.slice(1); }
