"use client";

import Link from "next/link";
import { startTransition, useEffect, useOptimistic, useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { createTask, setDailyCompletionCount, setWeeklyCompletionCount, updateTask } from "@/app/actions/tasks";
import { setEventDayOutcome } from "@/app/actions/events";
import { setTaskFocus } from "@/app/actions/focus";
import { createCaptured, createQuickTask, setQuickTaskCompletion, updateQuickTask } from "@/app/actions/quick-tasks";
import { signOut } from "@/lib/auth-client";
import { DashboardShell } from "@/components/DashboardShell";
import { ProgressWidget } from "@/components/board/ProgressWidget";
import { IconCheck } from "@/components/icons";
import { QuickTasksSection } from "@/components/QuickTasksSection";
import { DailyRoutines, DayNav, WeeklyGoals } from "@/components/routines/RoutineLanes";
import { TodayView, type NewQuickTask } from "@/components/today/TodayView";
import { WeekBoard } from "@/components/week/WeekBoard";
import type { WeekDay } from "@/lib/week-logic";
import type { Captured } from "@/lib/quick-capture";
import { playCompletionSound } from "@/lib/completion-sound";
import { nextCompletionCount } from "@/lib/board-logic";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";
import type { DashboardData, DashboardProject, DashboardTask, QuickTask } from "@/lib/dashboard-types";
import { aggregateProgress } from "@/lib/task-logic";
import { localDateKey } from "@/lib/task-time";
import type { TodayExtras } from "@/lib/personal-data";
import { applyDashboardPatch, type DashboardPatch, type TodayItem } from "@/lib/today-logic";
import "@/app/board.css";

type View = "today" | "overview" | "daily" | "weekly";
const weekdays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
type BoardStatus = "pending" | "active" | "done";
type BoardItem =
  | { key: string; id: string; title: string; type: "DAILY"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: boolean; task: DashboardTask }
  | { key: string; id: string; title: string; type: "PROJECT"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: false; project: DashboardProject }
  | { key: string; id: string; title: string; type: "QUICK"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: boolean; quickTask: QuickTask };

export default function DashboardClient({ data: serverData, view, week, extras }: { data: DashboardData; view: View; week?: WeekDay[]; extras?: TodayExtras }) {
  const router = useRouter();
  const [data, applyPatch] = useOptimistic(serverData, applyDashboardPatch);
  const [editor, setEditor] = useState<DashboardTask | "new" | null>(null);
  const [message, setMessage] = useState("");
  const tempId = useRef(0);
  const daily = data.tasks.filter((task) => task.frequency === "DAILY");
  const weekly = data.tasks.filter((task) => task.frequency === "WEEKLY");
  const todayKey = data.tasks[0]?.todayKey ?? data.quickTasks[0]?.todayKey ?? data.clockSnapshots[0]?.dateKey;

  const selectedDateKey = data.tasks[0]?.selectedDateKey ?? data.quickTasks[0]?.dateKey ?? todayKey ?? localDateKey(new Date(), "UTC");
  // Coming back to an open tab may mean a new day, or changes made from Telegram or Claude.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  // Shows the change at once; React drops it again when the action fails.
  function mutate(patch: DashboardPatch | null, action: () => Promise<unknown>, failure: string): Promise<boolean> {
    setMessage("");
    return new Promise((resolve) => startTransition(async () => {
      if (patch) applyPatch(patch);
      try { await action(); resolve(true); }
      catch { setMessage(failure); resolve(false); }
    }));
  }
  function setDailyCount(task: DashboardTask, dateKey: string, count: number) {
    if (dateKey > task.todayKey) return;
    const next = Math.max(0, count);
    const previous = dateKey === task.selectedDateKey ? task.completedCountOnSelectedDate : task.history?.daily?.points.find((point) => point.dateKey === dateKey)?.count ?? 0;
    if (next >= task.targetCount && next > previous) playCompletionSound();
    void mutate({ kind: "daily", taskId: task.id, dateKey, count: next }, () => setDailyCompletionCount({ taskId: task.id, dateKey, count: next }), "No pudimos actualizar la rutina. Inténtalo de nuevo.");
  }
  function setWeeklyCount(task: DashboardTask, count: number) {
    if (!task.canEditSelectedWeek) return;
    const next = Math.max(0, count);
    if (next > task.completedInSelectedWeek) playCompletionSound();
    void mutate({ kind: "weekly", taskId: task.id, count: next }, () => setWeeklyCompletionCount({ taskId: task.id, weekStart: task.selectedWeekStart, count: next }), "No pudimos actualizar la meta semanal. Inténtalo de nuevo.");
  }
  function setQuickCompleted(task: QuickTask, completed: boolean) {
    if (task.dateKey > task.todayKey) return;
    if (completed) playCompletionSound();
    void mutate({ kind: "quick", taskId: task.id, completed }, () => setQuickTaskCompletion({ taskId: task.id, dateKey: task.dateKey, completed }), "No pudimos actualizar la tarea. Inténtalo de nuevo.");
  }
  function setTodayCount(item: TodayItem, count: number) {
    if (item.kind === "QUICK") setQuickCompleted(item.quickTask, count > 0);
    else if (item.kind === "DAILY") setDailyCount(item.task, item.task.todayKey, count);
    else if (item.kind === "WEEKLY") setWeeklyCount(item.task, count);
    else {
      const completed = count > 0;
      if (completed) playCompletionSound();
      void mutate({ kind: "event", taskId: item.id, dateKey: item.dateKey, completed }, () => setEventDayOutcome({ taskId: item.id, dateKey: item.dateKey, outcome: completed ? "COMPLETED" : null }), "No pudimos actualizar el evento. Inténtalo de nuevo.");
    }
  }
  function addQuickTask(task: NewQuickTask) {
    const today = localDateKey(new Date(), task.timezone);
    const undated = task.dateKey === null;
    tempId.current += 1;
    const patch: DashboardPatch | null = undated || task.dateKey === today ? { kind: "quickAdd", task: { id: `temp-${tempId.current}`, title: task.title, reminderTime: task.reminderTime, dateKey: today, startDate: today, completed: false, carried: false, todayKey: today, undated } } : null;
    return mutate(patch, () => createQuickTask(task), "No pudimos añadir la tarea. Inténtalo de nuevo.");
  }
  function captureAll(items: Captured[]) {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return mutate(null, () => createCaptured({ items, timezone }), "No pudimos guardar lo que anotaste. No se ha guardado nada, inténtalo de nuevo.");
  }
  function setFocus(item: TodayItem, focused: boolean) {
    void mutate({ kind: "focus", taskId: item.id, focused }, () => setTaskFocus({ taskId: item.id, focused }), "No pudimos cambiar las tareas elegidas. Inténtalo de nuevo.");
  }
  function moveQuickTask(task: QuickTask, dateKey: string) {
    // Undoing brings it back to this list, so only leaving it can be predicted.
    const patch: DashboardPatch | null = task.undated ? { kind: "quickToday", taskId: task.id } : dateKey === task.dateKey ? null : { kind: "quickMove", taskId: task.id };
    return mutate(patch, () => updateQuickTask({ taskId: task.id, title: task.title, reminderTime: task.reminderTime, dateKey }), "No pudimos mover la tarea. Inténtalo de nuevo.");
  }
  function moveBoardItem(item: BoardItem, destination: BoardStatus) {
    if (!item.draggable || item.status === destination) return;
    if (item.type === "QUICK") setQuickCompleted(item.quickTask, destination === "done");
    else if (item.type === "DAILY") {
      const count = nextCompletionCount(item.count, item.target, destination);
      setDailyCount(item.task, item.task.todayKey, count);
      if (destination === "done" && count < item.target) setMessage(`Sumaste una repetición. Te faltan ${item.target - count}.`);
    }
  }
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }
  const overview = <KanbanBoard data={data} onCreate={() => setEditor("new")} onEdit={setEditor} onMove={moveBoardItem} onAdjustDaily={(item, count) => setDailyCount(item.task, item.task.todayKey, Math.min(item.target, count))} />;
  const switcher = <nav className="td-switch" aria-label="Vista de hoy">
    <Link href="/" aria-current={view === "today" ? "page" : undefined}>Lista</Link>
    <Link href="/?vista=tablero" aria-current={view === "overview" ? "page" : undefined}>Tablero</Link>
  </nav>;
  const content = view === "today" && extras ? <TodayView data={data} extras={extras} switcher={switcher} onCreateRoutine={() => setEditor("new")} onCount={setTodayCount} onAdd={addQuickTask} onCapture={captureAll} onMove={moveQuickTask} onFocus={setFocus} onEditRoutine={setEditor} />
    : view === "overview" ? overview
    : view === "daily" ? <>
      <DayNav dateKey={selectedDateKey} todayKey={todayKey ?? selectedDateKey} onGo={(dateKey) => router.push(dateKey ? `/daily?date=${dateKey}` : "/daily")} />
      <DailyRoutines tasks={daily} onCount={setDailyCount} onEdit={setEditor} onCreate={() => setEditor("new")} />
      <QuickTasksSection tasks={data.quickTasks} selectedDateKey={selectedDateKey} todayKey={todayKey ?? selectedDateKey} carryOver={data.quickTaskCarryOver} onToggle={(task) => setQuickCompleted(task, !task.completed)} />
    </>
    : <>
      {week && <WeekBoard days={week} undatedTasks={data.undatedTasks} todayKey={todayKey ?? localDateKey(new Date(), "UTC")} />}
      <WeeklyGoals tasks={weekly} onAdjust={setWeeklyCount} onEdit={setEditor} />
    </>;
  const headings: Record<View, [string, string]> = { today: ["Hoy", ""], overview: ["Hoy", "Tus tareas y proyectos en un tablero."], daily: ["Rutinas", "Lo que repites, y cómo te viene saliendo."], weekly: ["Tu semana", "Lo que toca cada día. Arrastra una tarea o usa «Mover a…» para cambiarla de día."] };
  return <DashboardShell userName={data.user.name} onCreate={() => setEditor("new")} onSignOut={logout} createLabel="Nueva rutina" hideHeader={view === "today"} heading={headings[view][0]} description={headings[view][1]}>
    {message && <p role="alert" className="kb-board-alert">{message}</p>}
    {view === "overview" && switcher}
    {content}
    {editor && <TaskEditor task={editor === "new" ? undefined : editor} initialFrequency={view === "weekly" ? "WEEKLY" : "DAILY"} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); router.refresh(); }} />}
  </DashboardShell>;
}

function KanbanBoard({ data, onCreate, onEdit, onMove, onAdjustDaily }: { data: DashboardData; onCreate: () => void; onEdit: (task: DashboardTask) => void; onMove: (item: BoardItem, destination: BoardStatus) => void; onAdjustDaily: (item: Extract<BoardItem, { type: "DAILY" }>, count: number) => void }) {
  const [filter, setFilter] = useState("");
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<BoardStatus | null>(null);
  const todayKey = data.clockSnapshots[0]?.dateKey ?? data.tasks[0]?.todayKey ?? data.quickTasks[0]?.todayKey ?? new Date().toISOString().slice(0, 10);
  const routinesToday = data.tasks.filter((task) => task.frequency === "DAILY" && (task.scheduledOnSelectedDate || task.completedCountOnSelectedDate > 0));
  const items: BoardItem[] = [
    ...routinesToday.map((task): BoardItem => {
      const count = task.completedCountOnSelectedDate;
      const target = Math.max(1, task.targetCount);
      const complete = count >= target;
      return {
        key: `routine-${task.id}`, id: task.id, title: task.title, type: "DAILY",
        status: complete ? "done" : count > 0 ? "active" : "pending", count, target,
        dateLabel: task.reminderTime ?? readableDate(task.startDate),
        draggable: task.canCompleteSelectedDate,
        task,
      };
    }),
    ...data.projects.map((project): BoardItem => ({
      key: `project-${project.id}`, id: project.id, title: project.title, type: "PROJECT",
      status: project.progress.percentage >= 100 ? "done" : project.progress.percentage === 0 ? "pending" : "active",
      count: project.progress.completed, target: project.progress.target, dateLabel: readableDate(project.startDate),
      draggable: false, project,
    })),
    ...data.quickTasks.map((task): BoardItem => ({
      key: `quick-${task.id}`, id: task.id, title: task.title, type: "QUICK",
      status: task.completed ? "done" : "pending", count: task.completed ? 1 : 0, target: 1,
      dateLabel: task.reminderTime ?? readableDate(task.dateKey), draggable: task.dateKey <= task.todayKey, quickTask: task,
    })),
  ];
  const visibleItems = items.filter((item) => item.title.toLocaleLowerCase("es").includes(filter.trim().toLocaleLowerCase("es")));
  const upcoming = data.events.flatMap((event) => event.days
    .filter((day) => day.dateKey >= todayKey && (day.status === "PENDING" || day.status === "UPCOMING"))
    .map((day) => ({ title: event.title, dateKey: day.dateKey })))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))[0];
  const statuses: Array<{ key: BoardStatus; title: string }> = [
    { key: "pending", title: "Pendiente" }, { key: "active", title: "En curso" }, { key: "done", title: "Hecha" },
  ];
  const eventDays = upcoming ? Math.max(0, Math.round((Date.parse(`${upcoming.dateKey}T12:00:00Z`) - Date.parse(`${todayKey}T12:00:00Z`)) / 86400000)) : 0;
  const eventDate = upcoming ? new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${upcoming.dateKey}T12:00:00`)) : "";

  function dragStart(event: DragEvent<HTMLElement>, item: BoardItem) {
    if (!item.draggable) { event.preventDefault(); return; }
    setDraggingKey(item.key);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.key);
  }
  // "En curso" only makes sense if more than one repetition is required.
  function canMoveTo(item: BoardItem, destination: BoardStatus) {
    if (destination === "active") return item.type !== "QUICK" && item.target > 1;
    return true;
  }
  function closeMenu(event: MouseEvent<HTMLElement>) {
    event.currentTarget.closest("details")?.removeAttribute("open");
  }

  return <section className="kb-overview" aria-label="Resumen y tablero de tareas">
    <div className="kb-widgets">
      <ProgressWidget label="Hoy" progress={aggregateProgress(routinesToday.map((task) => task.progress.daily))} />
      <ProgressWidget label="Semana" progress={data.progress.weekly} />
      <article className="ui-card kb-widget kb-event-widget">
        <p className="ui-label">Próximo evento</p>
        {upcoming ? <>
          <strong className="kb-widget-title">{upcoming.title}</strong>
          <p className="kb-widget-detail">{eventDate} · {eventDays === 0 ? "hoy" : `en ${eventDays} ${eventDays === 1 ? "día" : "días"}`}</p>
        </> : <>
          <strong className="kb-widget-title">Sin eventos próximos</strong>
          <a className="kb-widget-link" href="/events">Ver eventos →</a>
        </>}
      </article>
      <article className="ui-card kb-widget">
        <p className="ui-label">Pagos del mes</p>
        <strong className="kb-widget-title">{data.payments.pendingCount === 0 ? "Todo al día" : `${data.payments.pendingCount} pendientes`}</strong>
        <p className="kb-widget-detail">{formatARS(data.payments.pendingTotal)}</p>
        <a className="kb-widget-link" href="/pagos">Ver pagos →</a>
      </article>
    </div>
    <div className="kb-board-toolbar">
      <div>
        <p className="ui-label">Tu mapa</p>
        <h2 className="kb-board-heading">Tareas</h2>
      </div>
      <label className="kb-filter-label">
        <span className="sr-only">Filtrar tareas</span>
        <input className="ui-field kb-filter" type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Buscar una tarea" />
      </label>
    </div>
    <div className="kb-board" aria-label="Tablero de tareas">
      {statuses.map(({ key, title }) => {
        const columnItems = visibleItems.filter((item) => item.status === key);
        const isOver = overStatus === key;
        return <section key={key} className={`kb-column ${isOver ? "kb-is-over" : ""}`} aria-labelledby={`kb-column-${key}`}
          onDragOver={(event) => { if (!draggingKey) return; event.preventDefault(); setOverStatus(key); }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverStatus(null); }}
          onDrop={(event) => {
            event.preventDefault();
            const dragged = items.find((item) => item.key === event.dataTransfer.getData("text/plain"));
            if (dragged && canMoveTo(dragged, key)) onMove(dragged, key);
            setDraggingKey(null);
            setOverStatus(null);
          }}>
          <header className="kb-column-header">
            <h3 id={`kb-column-${key}`}>{title} <span>({columnItems.length})</span></h3>
            {key === "pending" && <button className="kb-add-button" type="button" onClick={onCreate} aria-label="Nueva rutina">+</button>}
          </header>
          <div className="kb-column-content">
            {columnItems.length === 0 ? <div className="kb-empty">
              <p>{filter ? "No hay coincidencias." : key === "done" ? "Aquí aparecerán tus tareas completadas." : "No hay tareas en esta columna."}</p>
              {key === "pending" && !filter && <button className="ui-button-ghost kb-empty-button" type="button" onClick={onCreate}>+ Nueva rutina</button>}
            </div> : columnItems.map((item, index) => {
              const checkable = item.type !== "PROJECT" && item.target === 1 && item.draggable;
              return <article key={item.key}
                className={`kb-card kb-status-${item.status} ui-enter ${draggingKey === item.key ? "kb-is-dragging" : ""}`}
                style={{ "--i": index } as CSSProperties}
                draggable={item.draggable}
                title={item.type === "PROJECT" ? "El progreso depende de sus tareas; no se puede mover desde aquí." : !item.draggable ? "Esta tarea no se puede editar en la fecha seleccionada." : undefined}
                onDragStart={(event) => dragStart(event, item)}
                onDragEnd={() => { setDraggingKey(null); setOverStatus(null); }}>
                <div className="kb-card-top">
                  <span className={`ui-chip ${item.status === "done" ? "ui-chip-success" : item.status === "active" ? "ui-chip-accent" : "ui-chip-warm"}`}>{item.type === "DAILY" ? "Diaria" : item.type === "PROJECT" ? "Proyecto" : "Rápida"}</span>
                  <details className="kb-menu">
                    <summary aria-label={`Acciones de ${item.title}`}>⋯</summary>
                    <div className="kb-menu-panel">
                      {item.draggable && statuses.filter((option) => canMoveTo(item, option.key)).map((option) => <button key={option.key} type="button" disabled={item.status === option.key} aria-label={`Mover ${item.title} a ${option.title}`} onClick={(event) => { closeMenu(event); onMove(item, option.key); }}>{option.title}</button>)}
                      {item.type === "DAILY" ? <button type="button" onClick={(event) => { closeMenu(event); onEdit(item.task); }}>Editar</button> : item.type === "QUICK" ? <a href="/daily" title="Abre Diarias para editar esta tarea">Editar</a> : <a href={`/projects/${item.project.id}`} onClick={closeMenu}>Abrir proyecto</a>}
                    </div>
                  </details>
                </div>
                <div className="kb-card-body">
                  {item.type === "DAILY" ?
                    <button className="kb-card-title kb-card-title-button" type="button" onClick={() => onEdit(item.task)}>{item.title}</button> :
                    <a className="kb-card-title" href={item.type === "PROJECT" ? `/projects/${item.project.id}` : "/daily"}>{item.title}</a>}
                  {checkable ? <button type="button" className="ui-button-ghost kb-card-check" onClick={() => onMove(item, item.status === "done" ? "pending" : "done")} aria-label={item.status === "done" ? `Marcar ${item.title} como pendiente` : `Completar ${item.title}`}>{item.status === "done" ? "Deshacer" : <><IconCheck className="size-4" /> Completar</>}</button> : <><div className="kb-progress-copy">
                    <span>Progreso</span>
                    {item.type === "DAILY" && item.target > 1 ?
                      <div className="kb-stepper" role="group" aria-label={`Repeticiones de ${item.title}`}>
                        <button type="button" disabled={item.count <= 0} aria-label={`Restar una repetición a ${item.title}`} onClick={() => onAdjustDaily(item, item.count - 1)}>−</button>
                        <span className="kb-stepper-count" aria-live="polite">{item.count}/{item.target}</span>
                        <button type="button" disabled={item.count >= item.target} aria-label={`Sumar una repetición a ${item.title}`} onClick={() => onAdjustDaily(item, item.count + 1)}>+</button>
                      </div> :
                      <strong>{item.count}<span>/{item.target}</span></strong>}
                  </div>
                  <div className="kb-progress-track" role="progressbar" aria-label={`Progreso de ${item.title}`} aria-valuemin={0} aria-valuemax={Math.max(1, item.target)} aria-valuenow={Math.min(item.count, item.target)}>
                    <span style={{ width: `${item.target ? Math.min(100, (item.count / item.target) * 100) : 0}%` }} />
                  </div></>}
                  <div className="kb-card-foot">
                    <span className={`kb-status-label kb-status-label-${item.status}`}>{item.status === "done" ? "✓ Hecha" : item.status === "active" ? "● En curso" : "○ Pendiente"}</span>
                    {item.dateLabel && <time className="kb-date-pill" dateTime={item.dateLabel}>{item.dateLabel}</time>}
                  </div>
                </div>
              </article>;
            })}
          </div>
        </section>;
      })}
    </div>
  </section>;
}

function formatARS(amount: number) { return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount); }
function readableDate(dateKey: string) { return new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dateKey}T12:00:00`)); }
function TaskEditor({ task, initialFrequency, onClose, onSaved }: { task?: DashboardTask; initialFrequency: "DAILY" | "WEEKLY"; onClose: () => void; onSaved: () => void }) {
  const [timezone] = useState(() => task?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [startDate] = useState(() => task?.startDate ?? localDateKey(new Date(), timezone));
  const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY">(task?.frequency ?? initialFrequency);
  const [days, setDays] = useState<number[]>(task?.scheduledWeekdays ?? []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  useDialogKeyboard<HTMLDivElement>(onClose, titleRef);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const values = {
      type: "ROUTINE" as const,
      title: String(form.get("title")),
      description: String(form.get("description") || ""),
      reminderTime: String(form.get("reminderTime") || "") || null,
      timezone: String(form.get("timezone") || timezone),
      startDate: String(form.get("startDate") || startDate),
      frequency,
      targetCount: Number(form.get("targetCount")) || 1,
      scheduledWeekdays: frequency === "DAILY" ? days : [],
    };
    try {
      if (task) await updateTask(task.id, values); else await createTask(values);
      onSaved();
    } catch {
      setError("No pudimos guardar la rutina. Revisa los datos e inténtalo de nuevo.");
      setBusy(false);
    }
  }

  return <div className="task-editor fixed inset-0 z-50 overflow-y-auto bg-[color:var(--canvas)]/95 px-4 py-8 sm:px-6 sm:py-12" role="dialog" aria-modal="true" aria-labelledby="editor-title">
    <form onSubmit={submit} className="te-form mx-auto w-full max-w-xl rounded-[var(--radius-lg)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-5 shadow-[var(--shadow-soft)] sm:p-8">
      <h2 id="editor-title" className="display-type text-[color:var(--text-primary)]">{task ? "Editar rutina" : "Nueva rutina"}</h2>
      <label>Título<input ref={titleRef} name="title" required maxLength={120} defaultValue={task?.title} autoComplete="off" className="ui-field" /></label>
      <fieldset>
        <legend>Se repite</legend>
        <div className="te-choices">
          {([["DAILY", "Por días"], ["WEEKLY", "Por semana"]] as const).map(([value, label]) => <label key={value} className="te-choice"><input type="radio" name="frequency" checked={frequency === value} onChange={() => setFrequency(value)} />{label}</label>)}
        </div>
      </fieldset>
      {frequency === "DAILY" && <fieldset>
        <legend>Qué días <span>(ninguno marcado = todos)</span></legend>
        <div className="te-days">{[1, 2, 3, 4, 5, 6, 0].map((index) => <label key={index} className="te-choice"><input type="checkbox" className="sr-only" checked={days.includes(index)} onChange={() => setDays((current) => current.includes(index) ? current.filter((item) => item !== index) : [...current, index])} />{weekdays[index]}</label>)}</div>
      </fieldset>}
      <div className="te-pair">
        <label>{frequency === "DAILY" ? "Veces al día" : "Veces por semana"}<input name="targetCount" type="number" inputMode="numeric" min="1" defaultValue={task?.targetCount ?? 1} className="ui-field" /></label>
        <label>Recordatorio <span>(opcional)</span><input name="reminderTime" type="time" defaultValue={task?.reminderTime || ""} className="ui-field" /></label>
      </div>
      <details className="te-more">
        <summary>Más opciones</summary>
        <label>Descripción<textarea name="description" rows={2} defaultValue={task?.description || ""} className="ui-field" /></label>
        <label>Fecha de inicio<input name="startDate" type="date" defaultValue={startDate} className="ui-field" /></label>
        <label>Zona horaria<input name="timezone" defaultValue={timezone} className="ui-field" /></label>
      </details>
      {error && <p role="alert" className="text-[color:var(--danger)]">{error}</p>}
      <div className="te-actions">
        <button type="button" onClick={onClose} className="ui-button-ghost">Cancelar</button>
        <button type="submit" disabled={busy} className="ui-button">{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  </div>;
}
