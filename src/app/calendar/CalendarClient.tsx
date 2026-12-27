"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState, useTransition, type DragEvent, type FormEvent } from "react";
import { createQuickTask, setQuickTaskCompletion, updateQuickTask } from "@/app/actions/quick-tasks";
import { setDailyCompletionCount } from "@/app/actions/tasks";
import { useDayGrid } from "@/components/day-grid";
import { DashboardShell } from "@/components/DashboardShell";
import { IconArrow, IconCheck } from "@/components/icons";
import { Scene } from "@/components/scene/Scene";
import type { Phase, SceneName } from "@/lib/appearance";
import { signOut } from "@/lib/auth-client";
import { playCompletionSound } from "@/lib/completion-sound";
import type { MonthData } from "@/lib/dal";
import { addMonths, monthLabel } from "@/lib/payment-logic";
import { applyWeekPatch, type WeekDay, type WeekItem, type WeekPatch } from "@/lib/week-logic";
import "./calendar.css";

/** One landscape per month, following the seasons of the southern hemisphere. */
const MONTH_SCENES: Array<[SceneName, Phase]> = [
  ["arrecife", "mediodia"], ["estanque", "mediodia"], ["pradera", "tarde"], ["pradera", "manana"], ["cielo", "tarde"], ["pueblo", "manana"],
  ["pueblo", "noche"], ["cielo", "noche"], ["estanque", "manana"], ["pradera", "mediodia"], ["arrecife", "tarde"], ["pueblo", "tarde"],
];
const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const MAX_STICKIES = 3;

const format = (dateKey: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));
const money = (amount: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
type Payment = MonthData["payments"][number];
type AddPatch = { kind: "add"; item: WeekItem; dateKey: string };

export function CalendarClient({ data }: { data: MonthData }) {
  const router = useRouter();
  const { monthKey, todayKey, payments } = data;
  const [days, patchDays] = useOptimistic(data.days, (current: WeekDay[], patch: WeekPatch | AddPatch) => patch.kind === "add"
    ? current.map((day) => day.dateKey === patch.dateKey ? { ...day, items: [...day.items, patch.item] } : day)
    : applyWeekPatch(current, patch));
  const [chosen, setChosen] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [turning, startTurning] = useTransition();
  const sheetRef = useRef<HTMLDivElement>(null);
  const tearRef = useRef<{ sheet: HTMLElement; forward: boolean } | null>(null);
  const tempId = useRef(0);

  const isCurrent = monthKey === todayKey.slice(0, 7);
  const inMonth = days.filter((day) => day.dateKey.startsWith(monthKey));
  const selected = chosen?.startsWith(monthKey) ? chosen : isCurrent ? todayKey : `${monthKey}-01`;
  const activeDays = inMonth.filter((day) => day.items.some((item) => item.done)).length;
  const grid = useDayGrid(days.map((day) => day.dateKey), selected, { right: 1, down: 7 });
  const [scene, phase] = MONTH_SCENES[Number(monthKey.slice(5)) - 1];

  /** The old sheet stays in sight until the new month is ready, and then comes off the wall. */
  function turnTo(next: string) {
    if (turning || next === monthKey) return;
    const sheet = sheetRef.current;
    if (sheet && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const copy = sheet.cloneNode(true) as HTMLElement;
      copy.setAttribute("aria-hidden", "true");
      copy.inert = true;
      copy.classList.add("cal-sheet-old");
      sheet.parentElement?.append(copy);
      tearRef.current = { sheet: copy, forward: next > monthKey };
    }
    startTurning(() => router.push(next === todayKey.slice(0, 7) ? "/calendar" : `/calendar?month=${next}`, { scroll: false }));
  }
  useEffect(() => {
    const tear = tearRef.current;
    if (turning || !tear) return;
    tearRef.current = null;
    const { sheet, forward } = tear;
    if (forward) {
      sheet.animate([
        { transform: "none" },
        { transform: "translateY(10px) rotate(-1.5deg)", offset: 0.25 },
        { transform: "translate(6%, 105%) rotate(11deg)", opacity: 0 },
      ], { duration: 720, easing: "cubic-bezier(.45, 0, .7, .4)" }).finished.finally(() => sheet.remove());
    } else {
      // Going back hangs the earlier sheet on top again.
      sheetRef.current?.parentElement?.append(sheet);
      sheet.style.zIndex = "0";
      sheetRef.current?.animate([{ transform: "translate(4%, -60%) rotate(-7deg)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 520, easing: "cubic-bezier(.2, .8, .3, 1)" }).finished.finally(() => sheet.remove());
    }
  }, [turning, monthKey]);
  useEffect(() => () => tearRef.current?.sheet.remove(), []);

  function mutate(patch: WeekPatch | AddPatch, action: () => Promise<unknown>, failure: string, success = ""): Promise<boolean> {
    setMessage("");
    return new Promise((resolve) => startTransition(async () => {
      patchDays(patch);
      try { await action(); setAnnouncement(success); resolve(true); } catch { setMessage(failure); resolve(false); }
    }));
  }
  function tick(item: WeekItem) {
    const count = item.done ? 0 : item.target;
    if (count) playCompletionSound();
    void mutate({ kind: "tick", key: item.key, count }, () => item.kind === "QUICK"
      ? setQuickTaskCompletion({ taskId: item.id, dateKey: item.tickKey, completed: count > 0 })
      : setDailyCompletionCount({ taskId: item.id, dateKey: item.tickKey, count }), "No pudimos actualizar la tarea. Inténtalo de nuevo.");
  }
  function move(item: WeekItem, dateKey: string) {
    if (!item.canMove || dateKey < todayKey || dateKey === item.tickKey) return;
    void mutate({ kind: "move", id: item.id, dateKey }, () => updateQuickTask({ taskId: item.id, title: item.title, reminderTime: item.time, dateKey }),
      "No pudimos mover la tarea. Inténtalo de nuevo.", `${item.title} pasa al ${format(dateKey, { weekday: "long", day: "numeric", month: "long" })}.`);
  }
  function add(title: string, time: string | null, dateKey: string) {
    tempId.current += 1;
    const id = `temp-${tempId.current}`;
    const item: WeekItem = { key: id, id, kind: "QUICK", title, time, done: false, count: 0, target: 1, tickKey: dateKey, canTick: false, canMove: false };
    return mutate({ kind: "add", item, dateKey },
      () => createQuickTask({ title, reminderTime: time, dateKey, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      "No pudimos añadir la tarea. Inténtalo de nuevo.");
  }
  function drop(event: DragEvent<HTMLElement>, dateKey: string) {
    event.preventDefault();
    const item = days.flatMap((day) => day.items).find((entry) => entry.key === dragging);
    if (item) move(item, dateKey);
    setDragging(null); setOver(null);
  }
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }

  const day = days.find((entry) => entry.dateKey === selected);
  return <DashboardShell userName={data.user.name} hideHeader onSignOut={logout}>
    <div className="cal">
      <div className="cal-wall">
        <div className="cal-nav">
          <button type="button" onClick={() => turnTo(addMonths(monthKey, -1))} aria-label="Mes anterior"><IconArrow className="size-5 cal-back" /></button>
          <button type="button" onClick={() => turnTo(todayKey.slice(0, 7))} disabled={isCurrent}>Este mes</button>
          <button type="button" onClick={() => turnTo(addMonths(monthKey, 1))} aria-label="Mes siguiente"><IconArrow className="size-5" /></button>
        </div>
        <div className="cal-hang" aria-busy={turning}>
          <div ref={sheetRef} className="cal-sheet">
            <header className="cal-head">
              <Scene scene={scene} phase={phase} done={activeDays} total={inMonth.length} still />
              <h1><span>{capitalize(format(`${monthKey}-01`, { month: "long" }))}</span> <small>{monthKey.slice(0, 4)}</small></h1>
            </header>
            <div className="cal-weekdays" aria-hidden="true">{WEEKDAYS.map((name) => <span key={name}><b>{name}</b><i>{name.slice(0, 1)}</i></span>)}</div>
            <ol className="cal-days" aria-label="Días del mes. Usa las flechas para recorrerlos." onKeyDown={grid.onKeyDown}>{days.map((entry) => <DayCell key={entry.dateKey} day={entry} payments={payments.filter((payment) => payment.dateKey === entry.dateKey)}
              todayKey={todayKey} outside={!entry.dateKey.startsWith(monthKey)} selected={entry.dateKey === selected} tabIndex={grid.tabIndex(entry.dateKey)} over={over === entry.dateKey}
              onSelect={() => entry.dateKey.startsWith(monthKey) ? setChosen(entry.dateKey) : turnTo(entry.dateKey.slice(0, 7))}
              onDrag={setDragging} onOver={(value) => { if (dragging && (!value || entry.dateKey >= todayKey)) setOver(value ? entry.dateKey : null); }} canDrop={dragging !== null && entry.dateKey >= todayKey}
              onDrop={(event) => drop(event, entry.dateKey)} />)}</ol>
          </div>
        </div>
      </div>
      {day && <DayPanel key={day.dateKey} day={day} todayKey={todayKey} payments={payments.filter((payment) => payment.dateKey === day.dateKey)}
        message={message} onTick={tick} onMove={move} onAdd={add} />}
      <p role="status" className="sr-only">{turning ? "Cambiando de mes" : announcement || monthLabel(monthKey)}</p>
    </div>
  </DashboardShell>;
}

function DayCell({ day, payments, todayKey, outside, selected, tabIndex, over, canDrop, onSelect, onDrag, onOver, onDrop }: {
  day: WeekDay; payments: Payment[]; todayKey: string; outside: boolean; selected: boolean; tabIndex: number; over: boolean; canDrop: boolean;
  onSelect: () => void; onDrag: (key: string | null) => void; onOver: (over: boolean) => void; onDrop: (event: DragEvent<HTMLElement>) => void;
}) {
  const routines = day.items.filter((item) => item.kind === "ROUTINE");
  const notes = day.items.filter((item) => item.kind !== "ROUTINE");
  const doneRoutines = routines.filter((item) => item.done).length;
  const shown = notes.slice(0, notes.length + payments.length > MAX_STICKIES ? MAX_STICKIES - 1 : MAX_STICKIES);
  const shownPayments = payments.slice(0, Math.max(0, MAX_STICKIES - shown.length - (notes.length + payments.length > MAX_STICKIES ? 1 : 0)));
  const hidden = notes.length + payments.length - shown.length - shownPayments.length;
  const isToday = day.dateKey === todayKey;
  const label = [
    format(day.dateKey, { weekday: "long", day: "numeric", month: "long" }), isToday && "hoy",
    notes.length > 0 && `${notes.length} ${notes.length === 1 ? "tarea" : "tareas"}`, payments.length > 0 && `${payments.length} ${payments.length === 1 ? "pago" : "pagos"}`,
    routines.length > 0 && `${doneRoutines} de ${routines.length} rutinas`,
  ].filter(Boolean).join(", ");
  return <li className="cal-day" data-outside={outside} data-past={day.dateKey < todayKey} data-over={over}
    onDragOver={(event) => { if (canDrop) { event.preventDefault(); onOver(true); } }}
    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onOver(false); }} onDrop={onDrop}>
    <button type="button" className="cal-open" data-day={day.dateKey} tabIndex={tabIndex} aria-label={label} aria-pressed={selected} onClick={onSelect} />
    <span className="cal-number">{Number(day.dateKey.slice(8))}
      {isToday && <svg viewBox="0 0 60 48" aria-hidden="true"><path d="M44 8C32 1 10 4 5 19s8 26 27 25 27-14 24-25S36 1 20 6" /></svg>}</span>
    {routines.length > 0 && day.dateKey <= todayKey && <span className="cal-dots" aria-hidden="true">{routines.slice(0, 6).map((item) => <i key={item.key} data-done={item.done} />)}</span>}
    <span className="cal-stickies" aria-hidden="true">
      {shown.map((item) => <span key={item.key} data-find={item.id} className="cal-sticky" data-kind={item.kind} data-done={item.done} draggable={item.canMove}
        onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", item.key); onDrag(item.key); }}
        onDragEnd={() => { onDrag(null); onOver(false); }} onClick={onSelect}>{item.title}</span>)}
      {shownPayments.map((payment) => <span key={payment.id} className="cal-sticky" data-kind="PAYMENT" data-done={payment.paid} onClick={onSelect}>{payment.title}</span>)}
      {hidden > 0 && <em>{hidden} más</em>}
    </span>
  </li>;
}

function DayPanel({ day, todayKey, payments, message, onTick, onMove, onAdd }: {
  day: WeekDay; todayKey: string; payments: Payment[]; message: string;
  onTick: (item: WeekItem) => void; onMove: (item: WeekItem, dateKey: string) => void; onAdd: (title: string, time: string | null, dateKey: string) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const done = day.items.filter((item) => item.done).length;
  const isToday = day.dateKey === todayKey;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    setTitle(""); setTime("");
    if (!(await onAdd(clean, time || null, day.dateKey))) { setTitle((current) => current || clean); setTime((current) => current || time); }
  }

  return <aside className="cal-panel" aria-labelledby="cal-panel">
    <header>
      <h2 id="cal-panel">{isToday ? "Hoy" : capitalize(format(day.dateKey, { weekday: "long", day: "numeric" }))}</h2>
      <p>{isToday ? format(day.dateKey, { weekday: "long", day: "numeric", month: "long" }) : format(day.dateKey, { month: "long", year: "numeric" })}</p>
    </header>
    {day.items.length > 0 && <div className="cal-progress" role="img" aria-label={`${done} de ${day.items.length} hechas`}>
      <span><i style={{ width: `${(done / day.items.length) * 100}%` }} /></span><b>{done} de {day.items.length}</b></div>}
    {message && <p role="alert" className="kb-board-alert">{message}</p>}
    {day.items.length + payments.length > 0 ? <ul>
      {day.items.map((item) => <li key={item.key} data-done={item.done} data-kind={item.kind}>
        {item.canTick && item.kind !== "EVENT"
          ? <button type="button" className="cal-check" aria-pressed={item.done} onClick={() => onTick(item)} aria-label={item.done ? `Marcar ${item.title} como pendiente` : `Completar ${item.title}`}>
            <span>{item.done && <IconCheck className="size-4" />}</span></button>
          : <i className="cal-mark" aria-hidden="true" />}
        <span className="cal-item"><span>{item.title}</span>
          <small>{[item.time, item.kind === "EVENT" && "Evento", item.kind === "ROUTINE" && (item.target > 1 ? `Rutina, ${item.count} de ${item.target}` : "Rutina")].filter(Boolean).join(", ")}</small></span>
        {item.kind === "EVENT" && <Link href="/events">Ver</Link>}
        {item.canMove && <MoveTo label={`Mover ${item.title} a otro día`} dateKey={day.dateKey} todayKey={todayKey} onMove={(dateKey) => onMove(item, dateKey)} />}
      </li>)}
      {payments.map((payment) => <li key={payment.id} data-done={payment.paid} data-kind="PAYMENT"><i className="cal-mark" aria-hidden="true" />
        <span className="cal-item"><span>{payment.title}</span><small>{payment.paid ? "Pagado" : "Vence este día"}, {money(payment.amount)}</small></span><Link href="/pagos">Ver</Link></li>)}
    </ul> : <p className="cal-free">{day.dateKey < todayKey ? "Ese día no quedó nada anotado." : "Día libre."}</p>}
    {day.dateKey >= todayKey && <form onSubmit={submit}>
      <input className="ui-field" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Añadir a este día" aria-label="Tarea nueva para este día" autoComplete="off" enterKeyHint="done" />
      <div><input className="ui-field" type="time" value={time} onChange={(event) => setTime(event.target.value)} aria-label="Hora, opcional" />
        <button type="submit" className="ui-button" disabled={!title.trim()}>Añadir</button></div>
    </form>}
  </aside>;
}

/** A day picked from the calendar moves the task at once. A typed one waits for Enter or for leaving the field: after the first digit it is already a date. */
function MoveTo({ label, dateKey, todayKey, onMove }: { label: string; dateKey: string; todayKey: string; onMove: (dateKey: string) => void }) {
  const typing = useRef(false);
  function commit(field: HTMLInputElement) {
    typing.current = false;
    if (field.validity.valid && field.value) onMove(field.value);
    else field.value = dateKey;
  }
  return <label className="cal-move">Mover<input type="date" min={todayKey} defaultValue={dateKey} aria-label={label}
    onKeyDown={(event) => { if (event.key === "Enter") commit(event.currentTarget); else if (event.key !== "Tab") typing.current = true; }}
    onPointerDown={() => { typing.current = false; }}
    onChange={(event) => { if (!typing.current) commit(event.currentTarget); }}
    onBlur={(event) => { if (typing.current) commit(event.currentTarget); }} /></label>;
}
