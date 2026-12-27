import type { CSSProperties } from "react";
import Link from "next/link";
import { startFocus, useFocusTimer } from "@/components/focus/focus-store";
import { IconCheck, IconFlame, IconPlus, IconTimer } from "@/components/icons";
import type { DashboardTask } from "@/lib/dashboard-types";
import { NOTE_COLORS } from "@/lib/personal-types";
import { nextTapCount, recentDays, routineStreak, type TodayItem } from "@/lib/today-logic";

type Routine = Extract<TodayItem, { kind: "DAILY" }>;
const QUICK_FOCUS_MINUTES = 25;

export function HabitTiles({ items, onCount, onEdit, onCreate }: {
  items: Routine[]; onCount: (item: TodayItem, count: number) => void; onEdit: (task: DashboardTask) => void; onCreate: () => void;
}) {
  const running = useFocusTimer() !== null;
  return <section className="hy-habits" aria-labelledby="hy-habits">
    <header className="bt-head"><h2 id="hy-habits">Rutinas</h2><Link href="/daily">Ver todas</Link></header>
    <ul>
      {items.map((item, index) => {
        const { task, count, target, done } = item;
        const streak = routineStreak(task);
        const multi = target > 1;
        return <li key={item.key} className="hb" data-done={done} style={{ "--hb": `var(--note-${NOTE_COLORS[index % NOTE_COLORS.length]})` } as CSSProperties}>
          <button type="button" className="hb-tap" aria-pressed={multi ? undefined : done} onClick={() => onCount(item, nextTapCount(count, target))}
            aria-label={done ? multi ? `Quitar una repetición de ${item.title}` : `Marcar ${item.title} como pendiente`
              : multi ? `Sumar una repetición de ${item.title}, ${count} de ${target}` : `Completar ${item.title}`} />
          <span className="hb-check" aria-hidden="true">
            {multi && <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" /><circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray={`${Math.min(1, count / target) * 100} 100`} /></svg>}
            {done ? <IconCheck className="size-5" /> : multi ? <IconPlus className="size-4" /> : null}
          </span>
          <span className="hb-side">
            {!done && !running && <button type="button" title={`Enfocarte ${QUICK_FOCUS_MINUTES} min`} aria-label={`Enfocarte ${QUICK_FOCUS_MINUTES} minutos en ${item.title}`}
              onClick={() => startFocus({ minutes: QUICK_FOCUS_MINUTES, taskId: item.id, title: item.title })}><IconTimer className="size-5" /></button>}
            {multi && count > 0 && !done && <button type="button" aria-label={`Quitar una repetición de ${item.title}`} onClick={() => onCount(item, count - 1)}>−</button>}
          </span>
          <div className="hb-text">
            <h3>{item.title}</h3>
            <p>{[multi && `${count} de ${target}`, item.time].filter(Boolean).join(", ") || item.note}</p>
          </div>
          <button type="button" className="hb-edit" title="Editar" aria-label={`Editar ${item.title}`} onClick={() => onEdit(task)}><span aria-hidden="true">···</span></button>
          <p className="hb-foot">
            <span className="hb-days" aria-hidden="true">{recentDays(task).map((day) => <i key={day.dateKey} data-state={day.state} />)}</span>
            {streak > 1 && <span className="hb-streak"><IconFlame className="size-4" />{streak}<span className="sr-only"> días seguidos</span></span>}
          </p>
        </li>;
      })}
      <li className="hb-new"><button type="button" onClick={onCreate}><IconPlus className="size-5" />Nueva rutina</button></li>
    </ul>
  </section>;
}
