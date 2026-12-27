"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { dismissFinished, startFocus, stopFocus, toggleFocus, useFinishedFocus, useFocusTimer, useSecondsLeft } from "@/components/focus/focus-store";
import { IconPause, IconPlay } from "@/components/icons";
import { deviceClock } from "@/components/today/capture-text";
import { signOut } from "@/lib/auth-client";
import type { FocusSessionItem } from "@/lib/personal-types";
import { addDays } from "@/lib/task-time";
import { Breathe } from "./Breathe";
import { Dial } from "./Dial";
import "./focus.css";

export type FocusOption = { label: string; items: Array<{ id: string; title: string }> };
const PRESETS = [5, 15, 25, 45, 60];

const watchDay = (onChange: () => void) => { const timer = setInterval(onChange, 60_000); return () => clearInterval(timer); };

export function FocusClient({ userName, options, sessions }: { userName: string; options: FocusOption[]; sessions: FocusSessionItem[] }) {
  const router = useRouter();
  const timer = useFocusTimer();
  const seconds = useSecondsLeft();
  const finished = useFinishedFocus();
  const today = useSyncExternalStore(watchDay, () => deviceClock().today, () => null);
  const [minutes, setMinutes] = useState(25);
  const [taskId, setTaskId] = useState("");
  const paused = timer !== null && timer.endsAt === null;
  const titleOf = (id: string) => options.flatMap((group) => group.items).find((item) => item.id === id)?.title ?? "";
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }

  return <DashboardShell userName={userName} heading="Enfoque" description="Gira la perilla, elige en qué y empieza." onSignOut={logout}>
    <div className="fo">
      <section className="fo-timer" aria-label="Temporizador">
        <Dial minutes={timer?.minutes ?? minutes} secondsLeft={timer ? seconds ?? timer.minutes * 60 : null} onChange={setMinutes} />
        <div className="fo-controls">
          <p role="status" className="fo-status">{!timer && finished ? <>
            <strong>Listo: {finished.minutes} min{finished.title && ` en ${finished.title}`}.</strong> Descansa un momento.
            <button type="button" className="td-link" onClick={dismissFinished}>Entendido</button>
          </> : null}</p>
          {timer ? <>
            <p className="fo-task">{paused ? "En pausa" : "Trabajando en"}<strong>{timer.title || "Lo que tengas delante"}</strong></p>
            <div className="fo-actions">
              <button type="button" className="ui-button fo-main" onClick={toggleFocus}>{paused ? <><IconPlay className="size-5" />Seguir</> : <><IconPause className="size-5" />Pausar</>}</button>
              <button type="button" className="ui-button-ghost" onClick={stopFocus}>Terminar ahora</button>
            </div>
          </> : <>
            <div className="fo-presets" role="group" aria-label="Minutos">{PRESETS.map((preset) => <button key={preset} type="button"
              aria-pressed={minutes === preset} onClick={() => setMinutes(preset)}>{preset}</button>)}</div>
            <label className="fo-select">Trabajando en
              <select className="ui-field" value={taskId} onChange={(event) => setTaskId(event.target.value)}>
                <option value="">Sin tarea concreta</option>
                {options.map((group) => <optgroup key={group.label} label={group.label}>
                  {group.items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </optgroup>)}
              </select>
            </label>
            <button type="button" className="ui-button fo-main" onClick={() => startFocus({ minutes, taskId: taskId || null, title: titleOf(taskId) })}>
              <IconPlay className="size-5" />Empezar</button>
          </>}
        </div>
      </section>
      {today && <Sessions sessions={sessions} today={today} />}
      <Breathe />
    </div>
  </DashboardShell>;
}

const format = (dateKey: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es", options).format(new Date(`${dateKey}T12:00:00`));
const duration = (minutes: number) => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;

function Sessions({ sessions, today }: { sessions: FocusSessionItem[]; today: string }) {
  const totals = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6))
    .map((dateKey) => ({ dateKey, minutes: sessions.filter((session) => session.dateKey === dateKey).reduce((sum, session) => sum + session.minutes, 0) }));
  const most = Math.max(60, ...totals.map((day) => day.minutes));
  const week = totals.reduce((sum, day) => sum + day.minutes, 0);
  return <section className="bt fo-sessions" aria-labelledby="fo-sessions">
    <header className="bt-head"><h2 id="fo-sessions">Últimas sesiones</h2>{week > 0 && <p>{duration(week)} en 7 días</p>}</header>
    <ol className="bt-bars">{totals.map((day) => <li key={day.dateKey} title={`${format(day.dateKey, { weekday: "long" })}: ${duration(day.minutes)}`}>
      <span className="bt-bar" aria-hidden="true"><i style={{ height: `${(day.minutes / most) * 100}%` }} /></span>
      <span aria-hidden="true">{format(day.dateKey, { weekday: "narrow" })}</span>
      <span className="sr-only">{format(day.dateKey, { weekday: "long" })}: {duration(day.minutes)}</span>
    </li>)}</ol>
    {sessions.length > 0 ? <ul className="fo-list">{sessions.slice(0, 6).map((session) => <li key={session.id}>
      <strong>{session.minutes} min</strong><span>{session.title || "Sin tarea concreta"}</span>
      <time dateTime={session.startedAt}>{session.dateKey === today ? "hoy" : format(session.dateKey, { weekday: "short" })}, {new Date(session.startedAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}</time>
    </li>)}</ul> : <p className="td-empty">Aquí verás en qué se fue tu tiempo de enfoque.</p>}
  </section>;
}
