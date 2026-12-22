"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { IconCheck, IconPlus } from "@/components/icons";
import { QuickTaskEditForm } from "@/components/QuickTasksSection";
import type { DashboardData, DashboardTask, QuickTask } from "@/lib/dashboard-types";
import { addDays, localDateKey } from "@/lib/task-time";
import { buildToday, nextTapCount, type TodayItem } from "@/lib/today-logic";
import "./today.css";

export type NewQuickTask = { title: string; reminderTime: string | null; dateKey: string; timezone: string };

type TodayViewProps = {
  data: DashboardData;
  onCount: (item: TodayItem, count: number) => void;
  onAdd: (task: NewQuickTask) => Promise<boolean>;
  onMove: (task: QuickTask, dateKey: string) => Promise<boolean>;
  onEditRoutine: (task: DashboardTask) => void;
};

export function TodayView({ data, onCount, onAdd, onMove, onEditRoutine }: TodayViewProps) {
  const [moved, setMoved] = useState<QuickTask | null>(null);
  const { day, week } = useMemo(() => buildToday(data), [data]);
  const todayKey = data.tasks[0]?.todayKey ?? data.quickTasks[0]?.todayKey ?? data.clockSnapshots[0]?.dateKey;
  // Only what was already done on arrival is tucked away. Anything ticked now stays
  // put, so the list never moves under the finger and a mistake is one tap to undo.
  // Keys carry the day because the page may stay open past midnight.
  const arrivalKey = (item: TodayItem) => `${todayKey}:${item.key}`;
  const [doneOnArrival] = useState(() => new Set(day.filter((item) => item.done).map(arrivalKey)));
  const open = day.filter((item) => !(item.done && doneOnArrival.has(arrivalKey(item))));
  const tucked = day.filter((item) => item.done && doneOnArrival.has(arrivalKey(item)));
  const doneCount = day.filter((item) => item.done).length;
  const allDone = day.length > 0 && doneCount === day.length;
  async function postpone(task: QuickTask) {
    // Tomorrow counted from now: the page may have been open since yesterday.
    const today = localDateKey(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (await onMove(task, addDays(today, 1))) setMoved(task);
  }
  async function undoPostpone(task: QuickTask) {
    setMoved(null);
    if (!(await onMove(task, task.todayKey))) setMoved(task);
  }
  const row = (item: TodayItem) => <TodayRow key={item.key} item={item} onCount={onCount} onPostpone={postpone} onEditRoutine={onEditRoutine} />;

  return <div className="td">
    <QuickCapture onAdd={onAdd} />

    <section aria-labelledby="td-day">
      <div className="td-heading">
        <h2 id="td-day">Para hoy</h2>
        {day.length > 0 && <p aria-live="polite">{doneCount} de {day.length} hechas</p>}
      </div>
      {day.length > 0 && <div className="td-progress" aria-hidden="true"><span style={{ transform: `scaleX(${doneCount / day.length})` }} /></div>}
      <div role="status" className="td-moved">{moved && <>
        <span>«{moved.title}» pasa a mañana.</span>
        <button type="button" className="td-link" onClick={() => void undoPostpone(moved)}>Deshacer</button>
      </>}</div>
      {open.length > 0 && <ul className="td-list">{open.map(row)}</ul>}
      {day.length === 0 && <p className="td-empty">No tienes nada para hoy. Escribe arriba lo primero que quieras hacer.</p>}
      {allDone && <p className="td-empty">Todo hecho por hoy.</p>}
      {tucked.length > 0 && <details className="td-done">
        <summary>Ya hechas ({tucked.length})</summary>
        <ul className="td-list">{tucked.map(row)}</ul>
      </details>}
    </section>

    {week.length > 0 && <section aria-labelledby="td-week">
      <div className="td-heading"><h2 id="td-week">Esta semana</h2></div>
      <ul className="td-list">{week.map(row)}</ul>
    </section>}

    {data.payments.pendingCount > 0 && <Link className="td-payments" href="/pagos">
      <span>{data.payments.pendingCount === 1 ? "1 pago pendiente" : `${data.payments.pendingCount} pagos pendientes`} este mes</span>
      <strong>{new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(data.payments.pendingTotal)}</strong>
    </Link>}
  </div>;
}

function TodayRow({ item, onCount, onPostpone, onEditRoutine }: { item: TodayItem; onCount: TodayViewProps["onCount"]; onPostpone: (task: QuickTask) => void; onEditRoutine: TodayViewProps["onEditRoutine"] }) {
  const [editing, setEditing] = useState(false);
  const titleRef = useRef<HTMLButtonElement>(null);
  const saving = item.id.startsWith("temp-");
  const multi = item.target > 1;

  if (editing && item.kind === "QUICK") {
    return <li className="td-row td-row-editing">
      <QuickTaskEditForm task={item.quickTask} onClose={() => {
        setEditing(false);
        requestAnimationFrame(() => titleRef.current?.focus());
      }} />
    </li>;
  }

  const tapLabel = item.done
    ? multi ? `Quitar una repetición de ${item.title}` : `Marcar ${item.title} como pendiente`
    : multi ? `Sumar una repetición de ${item.title}, ${item.count} de ${item.target}` : `Completar ${item.title}`;
  const text = <>
    <span className="td-title">{item.title}</span>
    {item.note && <span className="td-note">{item.note}</span>}
  </>;

  return <li className={`td-row ${item.done ? "is-done" : ""}`} aria-busy={saving}>
    <button type="button" className="td-check" disabled={saving} aria-label={tapLabel} aria-pressed={multi ? undefined : item.done}
      onClick={() => onCount(item, nextTapCount(item.count, item.target))}>
      <span>{item.done ? <IconCheck className="size-4" /> : multi ? <IconPlus className="size-4" /> : null}</span>
    </button>
    {item.kind === "EVENT"
      ? <Link className="td-text" href="/events">{text}</Link>
      : <button ref={titleRef} type="button" className="td-text" disabled={saving} title="Editar"
        onClick={() => item.kind === "QUICK" ? setEditing(true) : onEditRoutine(item.task)}>{text}</button>}
    {item.time && <time className="td-time" dateTime={item.time}>{item.time}</time>}
    {item.kind === "QUICK" && !item.done && <button type="button" className="td-postpone" disabled={saving} aria-label={`Pasar ${item.title} a mañana`}
      onClick={() => onPostpone(item.quickTask)}>Mañana</button>}
    {multi && <span className="td-count">
      {item.count > 0 && !item.done && <button type="button" aria-label={`Quitar una repetición de ${item.title}`} onClick={() => onCount(item, item.count - 1)}>−</button>}
      <span aria-live="polite">{item.count}/{item.target}</span>
    </span>}
  </li>;
}

function QuickCapture({ onAdd }: { onAdd: TodayViewProps["onAdd"] }) {
  const [title, setTitle] = useState("");
  const [showOptions, setShowOptions] = useState(false);
  const [time, setTime] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Read the clock now, in the same timezone we send: the page may have been open since yesterday.
    const today = localDateKey(new Date(), timezone);
    const dateKey = date || today;
    setTitle(""); setTime(""); setDate(""); setShowOptions(false); setStatus("");
    inputRef.current?.focus();
    if (await onAdd({ title: cleanTitle, reminderTime: time || null, dateKey, timezone })) {
      if (dateKey !== today) setStatus(`Añadida para el ${new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dateKey}T12:00:00`))}.`);
    } else {
      // Give everything back, or a retry would land on today without its time.
      setTitle((current) => current || cleanTitle);
      setTime((current) => current || time);
      setDate((current) => current || date);
      if (time || date) setShowOptions(true);
    }
  }

  return <form className="td-capture" onSubmit={submit}>
    <div className="td-capture-main">
      <input ref={inputRef} className="ui-field" value={title} onChange={(event) => setTitle(event.target.value)}
        aria-label="Nueva tarea" placeholder="¿Qué necesitas hacer?" maxLength={120} enterKeyHint="done" autoComplete="off" />
      <button type="submit" className="ui-button" disabled={!title.trim()}>Añadir</button>
    </div>
    {showOptions ? <div className="td-capture-options">
      <label>Día<input className="ui-field" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label>Hora<input className="ui-field" type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
    </div> : <button type="button" className="td-link" onClick={() => setShowOptions(true)}>Elegir día u hora</button>}
    <p role="status" className="td-status">{status}</p>
  </form>;
}
