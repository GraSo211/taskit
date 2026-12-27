"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Dial } from "@/app/enfoque/Dial";
import { setLook, useLook } from "@/components/appearance/look-store";
import { IconCheck } from "@/components/icons";
import { Scene, sceneInk } from "@/components/scene/Scene";
import { PALETTE_LABELS, PALETTES, phaseOfHour } from "@/lib/appearance";
import { playCompletionSound } from "@/lib/completion-sound";
import { noteLines, toggleNoteLine } from "@/lib/note-text";
import "@/app/calendar/calendar.css";
import "@/app/enfoque/focus.css";
import "@/app/notas/notes.css";
import "@/components/appearance/appearance.css";

const TASKS = ["Dar un paseo", "Leer unas páginas", "Llamar a mamá", "Regar las plantas"];
const never = () => () => {};

/** The landscape of Today, to try: it grows with each task ticked. */
export function LandingHero({ header }: { header: ReactNode }) {
  const phase = useSyncExternalStore(never, () => phaseOfHour(new Date().getHours()), () => null);
  const [done, setDone] = useState<readonly string[]>([TASKS[0]]);
  function toggle(task: string) {
    if (!done.includes(task)) playCompletionSound();
    setDone(done.includes(task) ? done.filter((other) => other !== task) : [...done, task]);
  }
  return <div className="ld-hero" data-ink={phase ? sceneInk("pradera", phase) : "light"}>
    {phase && <div className="ld-scene"><Scene scene="pradera" phase={phase} done={done.length * 3} total={TASKS.length * 3} /></div>}
    {header}
    <div className="ld-hero-body">
      <h1>Un paso cada día.</h1>
      <p>Taskit reúne tus rutinas, tareas y pagos en un solo lugar, y hace crecer un paisaje con lo que vas cumpliendo.</p>
      <Link className="ui-button ld-cta" href="/sign-in">Empezar</Link>
    </div>
    <div className="ld-try" role="group" aria-label="Prueba a completar tareas">
      {TASKS.map((task) => <button key={task} type="button" aria-pressed={done.includes(task)} onClick={() => toggle(task)}>
        <span aria-hidden="true">{done.includes(task) && <IconCheck className="size-4" />}</span>{task}</button>)}
    </div>
  </div>;
}

const STICKIES: Record<number, { title: string; kind: string; done?: boolean }> = {
  1: { title: "Turno dentista", kind: "QUICK", done: true }, 4: { title: "Alquiler", kind: "PAYMENT" }, 9: { title: "Cumple de Ana", kind: "QUICK" },
  11: { title: "Viaje", kind: "EVENT" }, 12: { title: "Viaje", kind: "EVENT" }, 13: { title: "Viaje", kind: "EVENT" },
};

export function LandingCalendar() {
  return <div className="ld-calendar cal-hang" aria-hidden="true">
    <div className="cal-sheet">
      <div className="cal-head"><Scene scene="arrecife" phase="mediodia" done={9} total={12} still /><p className="ld-month">Marzo</p></div>
      <ol className="cal-days">{Array.from({ length: 14 }, (_, index) => <li key={index} className="cal-day">
        <span className="cal-number">{index + 1}</span>
        {STICKIES[index] && <span className="cal-stickies"><span className="cal-sticky" data-kind={STICKIES[index].kind} data-done={STICKIES[index].done}>{STICKIES[index].title}</span></span>}
      </li>)}</ol>
    </div>
  </div>;
}

export function LandingTimer() {
  const [minutes, setMinutes] = useState(25);
  return <Dial minutes={minutes} secondsLeft={null} onChange={setMinutes} />;
}

export function LandingNote() {
  const [text, setText] = useState("Para la valija\n- [x] Pasaporte\n- Cargador\n- Libro nuevo");
  const paper = (color: string, tilt: number) => ({ "--note": `var(--note-${color})`, "--tilt": `${tilt}deg` }) as CSSProperties;
  return <div className="nt-board ld-board">
    <div className="nt" style={paper("yellow", -1.6)}>
      <div className="nt-text">{noteLines(text).map((line, index) => line.kind === "text" ? <p key={index}>{line.text}</p>
        : <button key={index} type="button" className="nt-item" aria-pressed={line.done} onClick={() => setText(toggleNoteLine(text, index))}>
          <span aria-hidden="true">{line.done && <IconCheck className="size-4" />}</span>{line.text}</button>)}</div>
    </div>
    <div className="nt" data-pinned="true" style={paper("pink", 1.4)}><div className="nt-text"><p>Idea: cena con todos el viernes</p></div></div>
  </div>;
}

export function LandingColors() {
  const { palette } = useLook();
  return <div className="ld-swatches" role="group" aria-label="Color">{PALETTES.map((option) => <button key={option} type="button" aria-pressed={palette === option}
    onClick={() => setLook({ palette: option })}><i data-swatch={option} aria-hidden="true" />{PALETTE_LABELS[option]}</button>)}</div>;
}
