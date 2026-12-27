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
  // The highest one seen, so ticking and unticking does not celebrate the same level twice.
  const [topLevel, setTopLevel] = useState(level);
  const [party, setParty] = useState<Party | null>(null);
  if (allDone !== wasDone || level > topLevel) {
    const reached = level > topLevel ? level : null;
    setWasDone(allDone);
    setTopLevel(Math.max(level, topLevel));
    // The level arrives a moment after the last tap of the day, and joins the party already on screen.
    if (allDone && wasDone) setParty({ id: party?.day ? party.id : (party?.id ?? 0) + 1, day: party?.day ?? false, level: reached });
    else if (allDone || reached) setParty({ id: (party?.id ?? 0) + 1, day: allDone, level: reached });
    else setParty(null);
  }
  return <section className="hy-hero" data-ink={phase ? sceneInk(scene, phase) : "light"} data-ready={phase !== null} aria-label="Resumen de hoy">
    {phase && <div className="hy-scene"><Scene scene={scene} phase={phase} done={done} total={total} /></div>}
    {party && <Confetti key={party.id} party={party} />}
    <p role="status" className="sr-only">{party?.level ? `Subiste al nivel ${party.level}.` : ""}</p>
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

type Party = { id: number; day: boolean; level: number | null };

const PIECES = 36;

/** Paper falling once over the whole screen, since the last task may be far below the landscape.
    Fixed numbers, so it needs no randomness while rendering. */
function Confetti({ party }: { party: Party }) {
  return createPortal(<div className="hy-party" aria-hidden="true"><p>{party.day ? "¡Día completo!" : `¡Nivel ${party.level}!`}{party.day && party.level && <small>Y llegas al nivel {party.level}</small>}</p>{Array.from({ length: PIECES }, (_, index) => <i key={index} style={{
    "--x": `${(index * 61.8) % 100}%`, "--drift": `${((index * 37) % 120) - 60}px`, "--turn": `${360 + (index * 97) % 720}deg`,
    "--wait": `${(index * 53) % 700}ms`, "--fall": `${1900 + (index * 71) % 1300}ms`,
  } as CSSProperties} />)}</div>, document.body);
}
