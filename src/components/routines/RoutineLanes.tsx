import { CompletionChart, CompletionLegend } from "@/components/CompletionCharts";
import { IconCheck, IconFlame } from "@/components/icons";
import type { DashboardTask } from "@/lib/dashboard-types";
import { addDays } from "@/lib/task-time";
import { completionRate, routineStreak } from "@/lib/today-logic";
import "./routines.css";

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const longDay = (dateKey: string) => new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dateKey}T12:00:00`));
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function DayNav({ dateKey, todayKey, onGo }: { dateKey: string; todayKey: string; onGo: (dateKey: string | null) => void }) {
  const previous = addDays(dateKey, -1);
  const next = addDays(dateKey, 1);
  const isToday = dateKey === todayKey;
  return <div className="rt-nav" role="group" aria-label="Elegir día">
    <h2 aria-live="polite">{isToday && <span>Hoy, </span>}{isToday ? longDay(dateKey) : capitalize(longDay(dateKey))}</h2>
    {!isToday && <button type="button" className="ui-button-ghost" onClick={() => onGo(null)}>Volver a hoy</button>}
    <button type="button" className="rt-arrow" onClick={() => onGo(previous)} aria-label={`Ver ${longDay(previous)}`}>‹</button>
    <button type="button" className="rt-arrow" onClick={() => onGo(next)} disabled={next > todayKey} aria-label={`Ver ${longDay(next)}`}>›</button>
  </div>;
}

export function DailyRoutines({ tasks, onCount, onEdit, onCreate }: {
  tasks: DashboardTask[]; onCount: (task: DashboardTask, dateKey: string, count: number) => void; onEdit: (task: DashboardTask) => void; onCreate: () => void;
}) {
  if (tasks.length === 0) return <div className="rt-empty">
    <p>Aquí vivirán tus rutinas, con su racha y sus últimas doce semanas.</p>
    <button type="button" className="ui-button" onClick={onCreate}>Crear la primera</button>
  </div>;
  return <section aria-label="Rutinas">
    <ul className="rt-list">{tasks.map((task) => <DailyRoutine key={task.id} task={task} onCount={onCount} onEdit={onEdit} />)}</ul>
    <CompletionLegend />
  </section>;
}

function DailyRoutine({ task, onCount, onEdit }: { task: DashboardTask; onCount: (task: DashboardTask, dateKey: string, count: number) => void; onEdit: (task: DashboardTask) => void }) {
  const { selectedDateKey, completedCountOnSelectedDate: count, targetCount } = task;
  const done = task.completedOnSelectedDate;
  const disabled = !task.canCompleteSelectedDate;
  const streak = routineStreak(task);
  const rate = completionRate(task);
  const days = task.scheduledWeekdays.length ? [...task.scheduledWeekdays].sort((left, right) => (left + 6) % 7 - (right + 6) % 7).map((day) => WEEKDAYS[day]).join(", ") : "Todos los días";
  const set = (next: number) => onCount(task, selectedDateKey, next);
  return <li className="rt" data-find={task.id} data-done={done} data-off={!task.scheduledOnSelectedDate}>
    <div className="rt-main">
      {targetCount > 1 ? <Stepper title={task.title} count={count} target={targetCount} disabled={disabled} onChange={set} />
        : <button type="button" className="rt-check" disabled={disabled} aria-pressed={done} onClick={() => set(done ? 0 : 1)}
          aria-label={done ? `Marcar ${task.title} como pendiente` : `Completar ${task.title}`}>{done && <IconCheck className="size-6" />}</button>}
      <div className="rt-text">
        <h3>{task.title}</h3>
        {task.description && <p>{task.description}</p>}
        <p>{capitalize(days)}{task.reminderTime && `, ${task.reminderTime}`}{!task.scheduledOnSelectedDate && ". Este día no te tocaba"}</p>
      </div>
      <button type="button" className="ui-button-ghost" aria-label={`Editar ${task.title}`} onClick={() => onEdit(task)}>Editar</button>
    </div>
    <div className="rt-history">
      <dl className="rt-stats">
        {streak > 0 && <div><dt>Racha</dt><dd><IconFlame className="size-5" />{streak} {streak === 1 ? "día" : "días"}</dd></div>}
        {rate !== null && <div><dt>Cumplida</dt><dd>{rate}%</dd></div>}
      </dl>
      <CompletionChart history={task.history} title={task.title} targetCount={targetCount} todayKey={task.todayKey}
        onCount={(dateKey, next) => onCount(task, dateKey, next)} />
    </div>
  </li>;
}

function Stepper({ title, count, target, disabled, onChange }: { title: string; count: number; target: number; disabled: boolean; onChange: (count: number) => void }) {
  return <div className="rt-stepper" role="group" aria-label={`Repeticiones de ${title}`}>
    <button type="button" disabled={disabled || count === 0} aria-label="Quitar una" onClick={() => onChange(count - 1)}>−</button>
    <span aria-live="polite" aria-label={`${count} de ${target}`}><strong>{count}</strong>/{target}</span>
    <button type="button" disabled={disabled} aria-label="Sumar una" onClick={() => onChange(count + 1)}>+</button>
  </div>;
}

export function WeeklyGoals({ tasks, onAdjust, onEdit }: { tasks: DashboardTask[]; onAdjust: (task: DashboardTask, count: number) => void; onEdit: (task: DashboardTask) => void }) {
  return <section className="rt-goals" aria-labelledby="rt-goals">
    <h2 id="rt-goals">Metas de la semana</h2>
    {tasks.length === 0 ? <p className="rt-hint">Una meta se cumple varias veces por semana, en los días que quieras. Créala como rutina «por semana».</p>
      : <ul>{tasks.map((task) => {
        const count = task.completedInSelectedWeek;
        return <li key={task.id} className="rt-goal" data-find={task.id} data-done={count >= task.targetCount}>
          <div className="rt-text">
            <h3>{task.title}</h3>
            {task.description && <p>{task.description}</p>}
            <span className="rt-pips" aria-hidden="true">{Array.from({ length: Math.min(14, Math.max(task.targetCount, count)) }, (_, index) => <i key={index} data-on={index < count} />)}</span>
          </div>
          <Stepper title={task.title} count={count} target={task.targetCount} disabled={!task.canEditSelectedWeek} onChange={(next) => onAdjust(task, next)} />
          <button type="button" className="ui-button-ghost" aria-label={`Editar ${task.title}`} onClick={() => onEdit(task)}>Editar</button>
        </li>;
      })}</ul>}
  </section>;
}
