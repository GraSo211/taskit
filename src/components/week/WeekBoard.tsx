"use client";

import { useRouter } from "next/navigation";
import { startTransition, useOptimistic, useState, type DragEvent } from "react";
import { setDailyCompletionCount } from "@/app/actions/tasks";
import { setQuickTaskCompletion, updateQuickTask } from "@/app/actions/quick-tasks";
import { IconCheck } from "@/components/icons";
import { playCompletionSound } from "@/lib/completion-sound";
import type { QuickTask } from "@/lib/dashboard-types";
import { addDays, getMondayWeekWindow } from "@/lib/task-time";
import { applyWeekPatch, type WeekDay, type WeekItem, type WeekPatch } from "@/lib/week-logic";
import type { WeekData } from "@/lib/dal";
import type { DayCheckin, FocusSessionItem } from "@/lib/personal-types";
import { reviewWeek } from "@/lib/week-review";
import { WeekReview } from "./WeekReview";
import "./week.css";

const UNDATED = "undated";
export type WeekExtras = WeekData & { checkins: DayCheckin[]; focusSessions: FocusSessionItem[] };
type Board = { days: WeekDay[]; undated: WeekItem[] };

const format = (dateKey: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));
const fullDay = (dateKey: string) => format(dateKey, { weekday: "long", day: "numeric", month: "long" });

function applyBoardPatch(board: Board, patch: WeekPatch): Board {
  const days = applyWeekPatch(board.days, patch);
  if (patch.kind === "schedule") return { days, undated: board.undated.filter((item) => item.id !== patch.item.id) };
  if (patch.kind === "move" && patch.dateKey === null) {
    const item = board.days.flatMap((day) => day.items).find((entry) => entry.kind === "QUICK" && entry.id === patch.id);
    return { days, undated: item ? [...board.undated, { ...item, time: null }] : board.undated };
  }
  return { days, undated: board.undated };
}

export function WeekBoard({ week, undatedTasks, todayKey }: { week: WeekExtras; undatedTasks: QuickTask[]; todayKey: string }) {
  const router = useRouter();
  const [board, patchBoard] = useOptimistic<Board, WeekPatch>({
    days: week.days,
    undated: undatedTasks.filter((task) => !task.completed).map((task) => ({
      key: `quick-${task.id}`, id: task.id, kind: "QUICK", title: task.title, time: null, done: false, count: 0, target: 1,
      tickKey: task.dateKey, canTick: false, canMove: true,
    })),
  }, applyBoardPatch);
  const [message, setMessage] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const weekStart = board.days[0].dateKey;
  const weekEnd = board.days[6].dateKey;
  const isCurrent = weekStart === getMondayWeekWindow(todayKey).start;
  const goTo = (dateKey: string) => router.push(`/weekly?date=${dateKey}`);

  function mutate(patch: WeekPatch, action: () => Promise<unknown>, failure: string, success = "") {
    setMessage("");
    startTransition(async () => {
      patchBoard(patch);
      try { await action(); setAnnouncement(success); }
      catch { setMessage(failure); }
    });
  }

  function tick(item: WeekItem) {
    const count = item.done ? 0 : item.target;
    if (count) playCompletionSound();
    mutate(
      { kind: "tick", key: item.key, count },
      () => item.kind === "QUICK"
        ? setQuickTaskCompletion({ taskId: item.id, dateKey: item.tickKey, completed: count > 0 })
        : setDailyCompletionCount({ taskId: item.id, dateKey: item.tickKey, count }),
      "No pudimos actualizar la tarea. Inténtalo de nuevo.",
    );
  }

  function move(item: WeekItem, from: string, to: string) {
    if (from === to || (to !== UNDATED && to < todayKey)) return;
    const dateKey = to === UNDATED ? null : to;
    mutate(
      from === UNDATED && dateKey ? { kind: "schedule", item, dateKey } : { kind: "move", id: item.id, dateKey },
      () => updateQuickTask({ taskId: item.id, title: item.title, reminderTime: dateKey ? item.time : null, dateKey }),
      "No pudimos mover la tarea. Inténtalo de nuevo.",
      dateKey ? `${item.title} pasa al ${fullDay(dateKey)}.` : `${item.title} queda sin fecha.`,
    );
  }

  function endDrag() { setDragging(null); setOver(null); }

  /** Makes a column receive dragged tasks. Days already gone do not. */
  function dropZone(column: string) {
    if (column !== UNDATED && column < todayKey) return {};
    return {
      onDragOver: (event: DragEvent<HTMLElement>) => { if (!dragging) return; event.preventDefault(); setOver(column); },
      onDragLeave: (event: DragEvent<HTMLElement>) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); },
      onDrop: (event: DragEvent<HTMLElement>) => {
        event.preventDefault();
        const [from, id] = event.dataTransfer.getData("text/plain").split("|");
        const source = from === UNDATED ? board.undated : board.days.find((day) => day.dateKey === from)?.items;
        const item = source?.find((entry) => entry.id === id && entry.canMove);
        if (item) move(item, from, column);
        endDrag();
      },
    };
  }

  const nextMonday = addDays(weekStart, 7);
  const destinations = [
    ...(todayKey > weekEnd ? [{ value: todayKey, label: "Hoy" }] : []),
    ...board.days.filter((day) => day.dateKey >= todayKey).map((day) => ({
      value: day.dateKey,
      label: `${capitalize(format(day.dateKey, { weekday: "long", day: "numeric" }))}${day.dateKey === todayKey ? " (hoy)" : ""}`,
    })),
    ...(nextMonday > todayKey ? [{ value: nextMonday, label: "Lunes siguiente" }] : []),
    { value: UNDATED, label: "Sin fecha" },
  ];

  const card = (item: WeekItem, column: string) => <li key={item.key}
    data-kind={item.kind}
    data-long={item.canMove && item.title.length > 20}
    className={`wk-card ${item.done ? "is-done" : ""} ${dragging === item.key ? "is-dragging" : ""}`}
    draggable={item.canMove}
    onDragStart={(event) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", `${column}|${item.id}`);
      setDragging(item.key);
    }}
    onDragEnd={endDrag}>
    {item.canTick && item.kind !== "EVENT" && <button type="button" className="wk-check" aria-pressed={item.done} onClick={() => tick(item)}
      aria-label={item.done ? `Marcar ${item.title} como pendiente` : `Completar ${item.title}`}>
      <span>{item.done && <IconCheck className="size-3.5" />}</span>
    </button>}
    <div className="wk-text">
      {item.time && <time dateTime={item.time}>{item.time}</time>}
      <span className="wk-title">{item.title}</span>
      {item.kind === "EVENT" && <span className="wk-kind">Evento{item.done ? ", hecho" : ""}</span>}
      {item.target > 1 && <span className="wk-kind">{item.count} de {item.target}</span>}
    </div>
    {item.canMove && <select className="wk-move" value="" aria-label={`Mover ${item.title} a otro día`}
      onChange={(event) => move(item, column, event.target.value)}>
      <option value="" disabled>Mover a…</option>
      {destinations.filter(({ value }) => value !== column).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select>}
  </li>;

  const items = board.days.flatMap((day) => day.items);
  const done = items.filter((item) => item.done).length;
  const share = items.length ? Math.round((done / items.length) * 100) : 0;
  const dayPage = (day: WeekDay) => {
    const past = day.dateKey < todayKey;
    const routines = day.items.filter((item) => item.kind === "ROUTINE");
    return <section key={day.dateKey} aria-label={fullDay(day.dateKey)}
    className={`wk-day ${day.dateKey === todayKey ? "is-today" : ""} ${past ? "is-past" : ""} ${over === day.dateKey ? "is-over" : ""}`} {...dropZone(day.dateKey)}>
    <h3><strong>{Number(day.dateKey.slice(8))}</strong><span>{format(day.dateKey, { weekday: "long" })}</span>{day.dateKey === todayKey && <em>Hoy</em>}</h3>
    {past && routines.length > 0 && <p className="wk-past">{routines.filter((item) => item.done).length} de {routines.length} rutinas</p>}
    {day.items.length > 0 ? <ul>{day.items.map((item) => card(item, day.dateKey))}</ul> : <p className="wk-empty">Libre</p>}
  </section>;
  };

  return <section className="wk" aria-labelledby="wk-title">
    <header className="wk-header">
      <div className="wk-ring">
        <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" /><circle cx="32" cy="32" r="27" pathLength="100" strokeDasharray={`${share} 100`} /></svg>
        <div><h2 id="wk-title">{format(weekStart, { day: "numeric", month: "short" })} – {format(weekEnd, { day: "numeric", month: "short", year: "numeric" })}</h2>
          <p>{items.length ? `${done} de ${items.length} hechas, ${share}%` : "Nada planeado todavía"}</p></div>
      </div>
      <div className="wk-nav">
        <button type="button" onClick={() => goTo(addDays(weekStart, -7))} aria-label="Semana anterior">‹</button>
        <button type="button" onClick={() => router.push("/weekly")} disabled={isCurrent}>Esta semana</button>
        <button type="button" onClick={() => goTo(addDays(weekStart, 7))} aria-label="Semana siguiente">›</button>
      </div>
    </header>
    {message && <p role="alert" className="kb-board-alert">{message}</p>}
    <p role="status" className="sr-only">{announcement}</p>

    <div className="wk-book">
      <div className="wk-page">{board.days.slice(0, 4).map(dayPage)}</div>
      <div className="wk-page">
        {board.days.slice(4).map(dayPage)}
        <section className={`wk-day wk-undated ${over === UNDATED ? "is-over" : ""}`} aria-labelledby="wk-undated" {...dropZone(UNDATED)}>
          <h3 id="wk-undated"><span>Sin fecha</span></h3>
          {board.undated.length > 0 ? <ul>{board.undated.map((item) => card(item, UNDATED))}</ul>
            : <p className="wk-empty">Suelta aquí lo que todavía no tenga día.</p>}
        </section>
      </div>
    </div>
    <WeekReview review={reviewWeek({ ...week, days: board.days, todayKey })} todayKey={todayKey} />
  </section>;
}

function capitalize(text: string) { return text.charAt(0).toUpperCase() + text.slice(1); }
