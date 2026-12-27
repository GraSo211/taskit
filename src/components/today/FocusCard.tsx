import Link from "next/link";
import { startFocus, stopFocus, toggleFocus, useFocusTimer, useSecondsLeft } from "@/components/focus/focus-store";
import { IconPause, IconPlay } from "@/components/icons";
import { formatClock } from "@/lib/focus-timer";
import type { FocusSessionItem } from "@/lib/personal-types";

export function FocusCard({ sessions, dateKey }: { sessions: FocusSessionItem[]; dateKey: string }) {
  const timer = useFocusTimer();
  const seconds = useSecondsLeft();
  const minutes = sessions.filter((session) => session.dateKey === dateKey).reduce((sum, session) => sum + session.minutes, 0);
  return <section className="bt fc" aria-labelledby="fc-title">
    <header className="bt-head"><h2 id="fc-title">Enfoque</h2><Link href="/enfoque">Abrir</Link></header>
    {timer && seconds !== null ? <div className="fc-running">
      <p><strong>{formatClock(seconds * 1000)}</strong><span>{timer.title || "Sin tarea"}</span></p>
      <button type="button" className="fc-round" onClick={toggleFocus} aria-label={timer.endsAt === null ? "Seguir" : "Pausar"}>
        {timer.endsAt === null ? <IconPlay className="size-5" /> : <IconPause className="size-5" />}</button>
      <button type="button" className="td-link" onClick={stopFocus}>Terminar</button>
    </div> : <>
      <div className="fc-presets">{[5, 15, 25, 45].map((preset) => <button key={preset} type="button" aria-label={`Empezar ${preset} minutos`}
        onClick={() => startFocus({ minutes: preset, taskId: null, title: "" })}><strong>{preset}</strong> min</button>)}</div>
      <p className="fc-total">{minutes > 0 ? `Hoy llevas ${minutes} min.` : "Elige un rato y empieza."}</p>
    </>}
  </section>;
}
