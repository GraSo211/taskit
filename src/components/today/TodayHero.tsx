import type { ReactNode } from "react";
import { useLook } from "@/components/appearance/look-store";
import { IconFlame, IconStar } from "@/components/icons";
import { Scene, sceneInk } from "@/components/scene/Scene";
import { greetingFor, phaseOfHour } from "@/lib/appearance";
import { levelFor } from "@/lib/today-logic";
import { longDate } from "./capture-text";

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
  return <section className="hy-hero" data-ink={phase ? sceneInk(scene, phase) : "light"} data-ready={phase !== null} aria-label="Resumen de hoy">
    {phase && <div className="hy-scene"><Scene scene={scene} phase={phase} done={done} total={total} /></div>}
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
