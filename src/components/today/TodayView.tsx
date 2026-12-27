"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore, type ClipboardEvent, type FormEvent, type ReactNode } from "react";
import { IconCheck, IconPlus, IconStar } from "@/components/icons";
import { QuickTaskEditForm } from "@/components/QuickTasksSection";
import type { DashboardData, DashboardTask, QuickTask } from "@/lib/dashboard-types";
import { addDays, localDateKey } from "@/lib/task-time";
import { splitLines, type Captured } from "@/lib/quick-capture";
import { buildToday, dayStreak, FOCUS_LIMIT, groupByMoment, nextTapCount, nextUp, type TodayItem } from "@/lib/today-logic";
import type { TodayExtras } from "@/lib/personal-data";
import { EventCard, PaymentsCard, RhythmCard } from "./BentoCards";
import { BrainDump } from "./BrainDump";
import { describeCapture, deviceClock, readCapture } from "./capture-text";
import { CheckinCard } from "./CheckinCard";
import { FocusCard } from "./FocusCard";
import { HabitTiles } from "./HabitTiles";
import { Leftovers } from "./Leftovers";
import { TodayHero } from "./TodayHero";
import { longDate } from "@/lib/display-text";
import "./today.css";
import "./bento.css";
import "./hoy.css";

export type NewQuickTask = { title: string; reminderTime: string | null; dateKey: string | null; timezone: string };

type TodayViewProps = {
  data: DashboardData;
  extras: TodayExtras;
  switcher: ReactNode;
  onCount: (item: TodayItem, count: number) => void;
  onAdd: (task: NewQuickTask) => Promise<boolean>;
  onCapture: (items: Captured[]) => Promise<boolean>;
  onMove: (task: QuickTask, dateKey: string) => Promise<boolean>;
  onBringLeftovers: (tasks: QuickTask[]) => Promise<boolean>;
  onFocus: (item: TodayItem, focused: boolean) => void;
  onEditRoutine: (task: DashboardTask) => void;
  onCreateRoutine: () => void;
};

function watchMinute(onChange: () => void) {
  const timer = setInterval(onChange, 15_000);
  return () => clearInterval(timer);
}

export function TodayView({ data, extras, switcher, onCount, onAdd, onCapture, onMove, onBringLeftovers, onFocus, onEditRoutine, onCreateRoutine }: TodayViewProps) {
  // Only the device knows the hour, so the server renders this part empty.
  const clock = useSyncExternalStore(watchMinute, () => deviceClock().time, () => null);
  const [moved, setMoved] = useState<QuickTask | null>(null);
  const { day, week, undated } = useMemo(() => buildToday(data), [data]);
  const todayKey = data.tasks[0]?.todayKey ?? data.quickTasks[0]?.todayKey ?? data.clock?.dateKey;
  // Only what was already done on arrival is tucked away. Anything ticked now stays
  // put, so the list never moves under the finger and a mistake is one tap to undo.
  // Keys carry the day because the page may stay open past midnight.
  const arrivalKey = (item: TodayItem) => `${todayKey}:${item.key}`;
  const [doneOnArrival] = useState(() => new Set(day.filter((item) => item.done).map(arrivalKey)));
  const focus = day.filter((item) => item.focused);
  // Routines have their own tiles, so the list holds what only happens today.
  const routines = day.filter((item) => item.kind === "DAILY");
  const rest = day.filter((item) => !item.focused && item.kind !== "DAILY");
  const open = rest.filter((item) => !(item.done && doneOnArrival.has(arrivalKey(item))));
  const groups = groupByMoment(open);
  const next = clock ? nextUp(day, clock) : null;
  const tucked = rest.filter((item) => item.done && doneOnArrival.has(arrivalKey(item)));
  const doneCount = day.filter((item) => item.done).length;
  async function postpone(task: QuickTask) {
    // Tomorrow counted from now: the page may have been open since yesterday.
    const today = localDateKey(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (await onMove(task, addDays(today, 1))) setMoved(task);
  }
  async function undoPostpone(task: QuickTask) {
    setMoved(null);
    if (!(await onMove(task, task.todayKey))) setMoved(task);
  }
  const row = (item: TodayItem) => <TodayRow key={item.key} item={item} onCount={onCount} onPostpone={postpone} onEditRoutine={onEditRoutine}
    onFocus={onFocus} canFocus={focus.length < FOCUS_LIMIT} onPlanToday={(task) => void onMove(task, task.todayKey)} />;

  // Without any task yet, only the device can say what day it is.
  const dateKey = todayKey ?? (clock ? deviceClock().today : null);

  return <div className="td">
    <TodayHero clock={clock} dateKey={dateKey} name={data.user.name} done={doneCount} total={day.length} next={next}
      streak={dayStreak(data.tasks, data.earlierDayStreak)} completions={extras.completions} switcher={switcher} />
    <section className="bt hy-capture" aria-label="Apuntar"><QuickCapture onAdd={onAdd} onCapture={onCapture} /></section>
    {data.leftovers.length > 0 && <Leftovers tasks={data.leftovers} onBring={onBringLeftovers} />}

    <div className="hy-grid">
      <div className="hy-main">
        <HabitTiles items={routines} onCount={onCount} onEdit={onEditRoutine} onCreate={onCreateRoutine} />

        <section className="bt" aria-labelledby="td-day">
          <header className="bt-head"><h2 id="td-day">Tareas</h2></header>
          <div role="status" className="td-moved">{moved && <>
            <span>«{moved.title}» pasa a mañana.</span>
            <button type="button" className="td-link" onClick={() => void undoPostpone(moved)}>Deshacer</button>
          </>}</div>
          {groups.map((group) => <div key={group.label} className="td-group">
            {groups.length > 1 && <h3>{group.label}</h3>}
            <ul className="td-list">{group.items.map(row)}</ul>
          </div>)}
          {open.length === 0 && <p className="td-empty">{rest.length > 0 ? "Hecho todo lo de esta lista."
            : focus.some((item) => item.kind !== "DAILY") ? "No hay nada más aparte de las elegidas." : "Nada apuntado para hoy."}</p>}
          {tucked.length > 0 && <details className="td-done">
            <summary>Ya hechas ({tucked.length})</summary>
            <ul className="td-list">{tucked.map(row)}</ul>
          </details>}
        </section>

        <UndatedSection items={undated} row={row} onAdd={onAdd} />
        <div className="hy-pair">
          <EventCard events={data.events} todayKey={dateKey} />
          <PaymentsCard payments={data.payments} />
        </div>
      </div>

      <div className="hy-side">
        <section className="bt hy-three" aria-labelledby="bt-focus">
          <header className="bt-head"><h2 id="bt-focus">Las {FOCUS_LIMIT} de hoy</h2>{focus.length > 0 && <p>{focus.filter((item) => item.done).length} de {focus.length}</p>}</header>
          {focus.length > 0 ? <ul className="td-list">{focus.map(row)}</ul>
            : <p className="bt-hint"><IconStar className="size-5" />Marca con la estrella lo que más importa hoy.</p>}
        </section>
        {dateKey && <CheckinCard checkins={extras.checkins} dateKey={dateKey} />}
        {dateKey && <FocusCard sessions={extras.focusSessions} dateKey={dateKey} />}
        {week.length > 0 && <section className="bt" aria-labelledby="td-week">
          <header className="bt-head"><h2 id="td-week">Metas de la semana</h2><Link href="/weekly">Ver semana</Link></header>
          <ul className="td-list">{week.map(row)}</ul>
        </section>}
        <RhythmCard tasks={data.tasks} />
      </div>
    </div>
  </div>;
}

function UndatedSection({ items, row, onAdd }: { items: TodayItem[]; row: (item: TodayItem) => ReactNode; onAdd: TodayViewProps["onAdd"] }) {
  const [title, setTitle] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setTitle("");
    if (!(await onAdd({ title: cleanTitle, reminderTime: null, dateKey: null, timezone: deviceClock().timezone }))) {
      setTitle((current) => current || cleanTitle);
    }
  }

  const pending = items.filter((item) => !item.done).length;
  return <section className="bt" aria-labelledby="td-undated">
    <header className="bt-head">
      <h2 id="td-undated">Sin fecha</h2>
      {pending > 0 && <p>{pending === 1 ? "1 pendiente" : `${pending} pendientes`}</p>}
    </header>
    {items.length > 0 ? <ul className="td-list">{items.map(row)}</ul>
      : <p className="td-empty">Lo que quieres hacer algún día, sin que ocupe el de hoy.</p>}
    <form className="td-capture-main td-undated-add" onSubmit={submit}>
      <input className="ui-field" value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Nueva tarea sin fecha"
        placeholder="Añadir algo sin fecha" maxLength={120} enterKeyHint="done" autoComplete="off" />
      <button type="submit" className="ui-button-ghost" disabled={!title.trim()}>Añadir</button>
    </form>
  </section>;
}

function TodayRow({ item, canFocus, onCount, onFocus, onPlanToday, onPostpone, onEditRoutine }: { item: TodayItem; canFocus: boolean; onCount: TodayViewProps["onCount"]; onFocus: TodayViewProps["onFocus"]; onPlanToday: (task: QuickTask) => void; onPostpone: (task: QuickTask) => void; onEditRoutine: TodayViewProps["onEditRoutine"] }) {
  const [editing, setEditing] = useState(false);
  const titleRef = useRef<HTMLButtonElement>(null);
  const saving = item.id.startsWith("temp-");
  const multi = item.target > 1;
  const undated = item.kind === "QUICK" && item.quickTask.undated;
  const hasSide = item.time !== null || multi || (item.kind === "QUICK" && !item.done);
  const starrable = item.kind !== "WEEKLY" && (item.focused || (!item.done && canFocus));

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

  return <li data-find={item.id} className={`td-row ${item.done ? "is-done" : ""}`} aria-busy={saving}>
    <button type="button" className="td-check" disabled={saving} aria-label={tapLabel} aria-pressed={multi ? undefined : item.done}
      onClick={() => onCount(item, nextTapCount(item.count, item.target))}>
      <span>{item.done ? <IconCheck className="size-4" /> : multi ? <IconPlus className="size-4" /> : null}</span>
    </button>
    {item.kind === "EVENT"
      ? <Link className="td-text" href="/events">{text}</Link>
      : <button ref={titleRef} type="button" className="td-text" disabled={saving} title="Editar"
        onClick={() => item.kind === "QUICK" ? setEditing(true) : onEditRoutine(item.task)}>{text}</button>}
    {hasSide && <span className="td-side">
      {item.time && <time className="td-time" dateTime={item.time}>{item.time}</time>}
      {undated && !item.done && <button type="button" className="td-postpone" disabled={saving} aria-label={`Hacer ${item.title} hoy`}
        onClick={() => onPlanToday(item.quickTask)}>Hoy</button>}
      {item.kind === "QUICK" && !undated && !item.done && <button type="button" className="td-postpone" disabled={saving} aria-label={`Pasar ${item.title} a mañana`}
        onClick={() => onPostpone(item.quickTask)}>Mañana</button>}
      {multi && <span className="td-count">
        {item.count > 0 && !item.done && <button type="button" aria-label={`Quitar una repetición de ${item.title}`} onClick={() => onCount(item, item.count - 1)}>−</button>}
        <span aria-live="polite">{item.count}/{item.target}</span>
      </span>}
    </span>}
    {starrable && <button type="button" className="td-star" disabled={saving} aria-pressed={item.focused}
      aria-label={`${item.title}, entre las ${FOCUS_LIMIT} de hoy`} title={item.focused ? `Quitar de las ${FOCUS_LIMIT} de hoy` : `Elegir entre las ${FOCUS_LIMIT} de hoy`}
      onClick={() => onFocus(item, !item.focused)}><IconStar className="size-5" /></button>}
    {!starrable && item.kind !== "WEEKLY" && <span className="td-star-gap" aria-hidden="true" />}
  </li>;
}

function QuickCapture({ onAdd, onCapture }: Pick<TodayViewProps, "onAdd" | "onCapture">) {
  const [title, setTitle] = useState("");
  // What the text seems to say about when; null when it says nothing or was dismissed.
  const [reading, setReading] = useState<Captured | null>(null);
  const [literal, setLiteral] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [time, setTime] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [dump, setDump] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // A day or an hour chosen by hand always wins over the text.
  const manual = Boolean(date || time);

  function change(text: string) {
    setTitle(text);
    const read = readCapture(text);
    setReading(read.kind === "ROUTINE" || read.dateKey !== null ? read : null);
    if (!text.trim()) setLiteral(false);
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (splitLines(text).length < 2) return;
    // An input would join the lines into one title.
    event.preventDefault();
    setDump([title, text].filter((part) => part.trim()).join("\n"));
  }

  function closeDump(saved: number) {
    setDump(null);
    if (saved) { setTitle(""); setReading(null); setStatus(saved === 1 ? "1 guardada." : `${saved} guardadas.`); }
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = title.trim();
    if (!text) return;
    const { today, timezone } = deviceClock();
    const read = readCapture(text);
    const captured: Captured = manual || literal
      ? { kind: "TASK", title: text, dateKey: date || today, reminderTime: time || null }
      : read.kind === "TASK" ? { ...read, dateKey: read.dateKey ?? today } : read;
    setTitle(""); setReading(null); setLiteral(false); setTime(""); setDate(""); setShowOptions(false); setStatus("");
    inputRef.current?.focus();
    const saved = captured.kind === "ROUTINE"
      ? await onCapture([captured])
      : await onAdd({ title: captured.title, reminderTime: captured.reminderTime, dateKey: captured.dateKey, timezone });
    if (saved) {
      if (captured.kind === "ROUTINE") setStatus(`Rutina creada: ${captured.title}, ${describeCapture(captured)}.`);
      else if (captured.dateKey && captured.dateKey !== today) setStatus(`Añadida para el ${longDate(captured.dateKey)}.`);
    } else {
      // Give everything back, or a retry would land on today without its time.
      setTitle((current) => current || text);
      setLiteral(literal);
      setTime((current) => current || time);
      setDate((current) => current || date);
      if (manual) setShowOptions(true);
    }
  }

  if (dump !== null) return <BrainDump initialText={dump} onSave={onCapture} onClose={closeDump} />;

  return <form className="td-capture" onSubmit={submit}>
    <div className="td-capture-main">
      <input ref={inputRef} className="ui-field" value={title} onChange={(event) => change(event.target.value)} onPaste={paste}
        aria-label="Nueva tarea" placeholder="Dentista martes 16:00" maxLength={120} enterKeyHint="done" autoComplete="off" />
      <button type="submit" className="ui-button" disabled={!title.trim()}>Añadir</button>
    </div>
    {reading && !literal && !manual && <p className="td-reading">
      <span><strong>{reading.title}</strong>, {describeCapture(reading)}</span>
      <button type="button" className="td-link" onClick={() => { setLiteral(true); inputRef.current?.focus(); }}>Dejar el texto tal cual</button>
    </p>}
    {showOptions && <div className="td-capture-options">
      <label>Día<input className="ui-field" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label>Hora<input className="ui-field" type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
    </div>}
    <div className="td-capture-more">
      {!showOptions && <button type="button" className="td-link" onClick={() => setShowOptions(true)}>Elegir día u hora</button>}
      <button type="button" className="td-link" onClick={() => setDump(title.trim())}>Anotar varias cosas</button>
    </div>
    <p role="status" className="td-status">{status}</p>
  </form>;
}
