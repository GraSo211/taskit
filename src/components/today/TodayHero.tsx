import { useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLook } from "@/components/appearance/look-store";
import { IconFlame, IconStar } from "@/components/icons";
import { Scene, sceneInk } from "@/components/scene/Scene";
import { greetingFor, phaseOfHour } from "@/lib/appearance";
import { levelFor } from "@/lib/today-logic";
import { longDate } from "@/lib/display-text";

type TodayHeroProps = {
  /** Null until the device says what time it is. */
  clock: string | null;
  dateKey: string | null;
  name: string;
  done: number;
  total: number;
  next: { title: string; time: string | null } | null;
  streak: number;
  completions: number;
  switcher: ReactNode;
};

export function TodayHero({ clock, dateKey, name, done, total, next, streak, completions, switcher }: TodayHeroProps) {
  const { scene } = useLook();
  const hour = clock === null ? null : Number(clock.slice(0, 2));
  const phase = hour === null ? null : phaseOfHour(hour);
  const { level, missing } = levelFor(completions);
  const allDone = total > 0 && done === total;
  // Celebrates only what was finished in front of the person, never a day already done on arrival.
  const [wasDone, setWasDone] = useState(allDone);
  const [party, setParty] = useState(0);
  if (allDone !== wasDone) {
    setWasDone(allDone);
    setParty(allDone ? party + 1 : 0);
  }
  return <section className="hy-hero" data-ink={phase ? sceneInk(scene, phase) : "light"} data-ready={phase !== null} aria-label="Resumen de hoy">
    {phase && <div className="hy-scene"><Scene scene={scene} phase={phase} done={done} total={total} /></div>}
    {party > 0 && <Confetti />}
    <div className="hy-top">
      <div className="hy-hello">
        <h1>{hour === null ? "Hola" : greetingFor(hour)}, {name.split(" ")[0]}</h1>
        <p>{dateKey && <span className="hy-date">{longDate(dateKey)}</span>}</p>
        <p className="hy-next">{next
          ? <>Lo siguiente: <strong>{next.title}</strong> a las {next.time}</>
          : allDone ? "Todo hecho por hoy. Disfruta de la vista."
            : total === 0 ? "Un día en blanco. Apunta lo primero que quieras hacer." : "Sin más horas marcadas. Elige por dónde seguir."}</p>
        <div className="hy-chips">
          {total > 0 && <p className="hy-chip hy-chip-main" aria-live="polite"><strong>{done} de {total}</strong> {done === 1 ? "hecha" : "hechas"}</p>}
          {streak > 1 && <p className="hy-chip" title="Días seguidos con alguna rutina cumplida"><IconFlame className="size-4" />{streak} días seguidos</p>}
          {completions > 0 && <p className="hy-chip" title={`Con ${missing} más pasas al nivel ${level + 1}`}><IconStar className="size-4" />Nivel {level}</p>}
        </div>
      </div>
      {switcher}
    </div>
  </section>;
}

const PIECES = 36;

/** Paper falling once over the whole screen, since the last task may be far below the landscape.
    Fixed numbers, so it needs no randomness while rendering. */
function Confetti() {
  return createPortal(<div className="hy-party" aria-hidden="true"><p>¡Día completo!</p>{Array.from({ length: PIECES }, (_, index) => <i key={index} style={{
    "--x": `${(index * 61.8) % 100}%`, "--drift": `${((index * 37) % 120) - 60}px`, "--turn": `${360 + (index * 97) % 720}deg`,
    "--wait": `${(index * 53) % 700}ms`, "--fall": `${1900 + (index * 71) % 1300}ms`,
  } as CSSProperties} />)}</div>, document.body);
}
