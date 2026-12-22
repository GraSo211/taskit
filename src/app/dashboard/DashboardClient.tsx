"use client";

import Link from "next/link";
import { startTransition, useEffect, useOptimistic, useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { createTask, setDailyCompletionCount, setWeeklyCompletionCount, updateTask } from "@/app/actions/tasks";
import { setEventDayOutcome } from "@/app/actions/events";
import { createQuickTask, setQuickTaskCompletion, updateQuickTask } from "@/app/actions/quick-tasks";
import { signOut } from "@/lib/auth-client";
import { DashboardShell } from "@/components/DashboardShell";
import { ProgressWidget } from "@/components/board/ProgressWidget";
import { CompletionChart } from "@/components/CompletionCharts";
import { IconCalendar, IconCheck, IconHistory, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { QuickTasksSection } from "@/components/QuickTasksSection";
import { TodayView, type NewQuickTask } from "@/components/today/TodayView";
import { playCompletionSound } from "@/lib/completion-sound";
import { nextCompletionCount } from "@/lib/board-logic";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";
import type { DashboardData, DashboardProject, DashboardTask, QuickTask } from "@/lib/dashboard-types";
import { aggregateProgress } from "@/lib/task-logic";
import { localDateKey } from "@/lib/task-time";
import { applyDashboardPatch, type DashboardPatch, type TodayItem } from "@/lib/today-logic";
import "@/app/board.css";

type View = "today" | "overview" | "daily" | "weekly";
const weekdays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
type BoardStatus = "pending" | "active" | "done";
type BoardItem =
  | { key: string; id: string; title: string; type: "DAILY"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: boolean; task: DashboardTask }
  | { key: string; id: string; title: string; type: "PROJECT"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: false; project: DashboardProject }
  | { key: string; id: string; title: string; type: "QUICK"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: boolean; quickTask: QuickTask };

export default function DashboardClient({ data: serverData, view }: { data: DashboardData; view: View }) {
  const router = useRouter();
  const [data, applyPatch] = useOptimistic(serverData, applyDashboardPatch);
  const [editor, setEditor] = useState<DashboardTask | "new" | null>(null);
  const [message, setMessage] = useState("");
  const tempId = useRef(0);
  const daily = data.tasks.filter((task) => task.frequency === "DAILY");
  const weekly = data.tasks.filter((task) => task.frequency === "WEEKLY");
  const todayKey = data.tasks[0]?.todayKey ?? data.quickTasks[0]?.todayKey ?? data.clockSnapshots[0]?.dateKey;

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
  function toggleAtDate(task: DashboardTask, dateKey: string, completed: boolean) { setDailyCount(task, dateKey, completed ? 0 : task.targetCount); }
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
    const isToday = task.dateKey === localDateKey(new Date(), task.timezone);
    tempId.current += 1;
    const patch: DashboardPatch | null = isToday ? { kind: "quickAdd", task: { id: `temp-${tempId.current}`, title: task.title, reminderTime: task.reminderTime, dateKey: task.dateKey, startDate: task.dateKey, completed: false, carried: false, todayKey: task.dateKey } } : null;
    return mutate(patch, () => createQuickTask(task), "No pudimos añadir la tarea. Inténtalo de nuevo.");
  }
  function moveQuickTask(task: QuickTask, dateKey: string) {
    // Undoing brings it back to this list, so only leaving it can be predicted.
    const patch: DashboardPatch | null = dateKey === task.dateKey ? null : { kind: "quickMove", taskId: task.id };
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
  const navItems = [{ label: "Resumen", href: "/", active: view === "overview" || view === "today", icon: <IconHome className="size-5" /> }, { label: "Diarias", href: "/daily", active: view === "daily", icon: <IconCalendar className="size-5" /> }, { label: "Semanales", href: "/weekly", active: view === "weekly", icon: <IconCalendar className="size-5" /> }, { label: "Proyectos", href: "/projects", active: false, icon: <IconTarget className="size-5" /> }, { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> }, { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> }];
  const overview = <KanbanBoard data={data} onCreate={() => setEditor("new")} onEdit={setEditor} onMove={moveBoardItem} onAdjustDaily={(item, count) => setDailyCount(item.task, item.task.todayKey, Math.min(item.target, count))} />;
  const content = view === "today" ? <TodayView data={data} onCount={setTodayCount} onAdd={addQuickTask} onMove={moveQuickTask} onEditRoutine={setEditor} />
    : view === "overview" ? overview
    : view === "daily" ? <DailyLane tasks={daily} quickTasks={data.quickTasks} carryOver={data.quickTaskCarryOver} onQuickToggle={(task) => setQuickCompleted(task, !task.completed)} onToggle={(task) => toggleAtDate(task, task.selectedDateKey, task.completedOnSelectedDate)} onAdjust={(task, count) => setDailyCount(task, task.selectedDateKey, count)} onAdjustDate={setDailyCount} onToggleDate={toggleAtDate} onEdit={setEditor} router={router} clockSnapshots={data.clockSnapshots} />
    : <WeeklyLane tasks={weekly} onAdjust={setWeeklyCount} onEdit={setEditor} router={router} clockSnapshots={data.clockSnapshots} />;
  const todayLabel = todayKey ? readableDate(todayKey) : "Un paso cada día";
  const headings: Record<View, [string, string]> = { today: ["Hoy", todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1)], overview: ["Hoy", "Tus tareas y proyectos en un tablero."], daily: ["Hoy cuenta", "Elige un paso pequeño y hazlo tuyo."], weekly: ["Mira más lejos", "Tus metas semanales toman forma con constancia."] };
  const isHome = view === "today" || view === "overview";
  return <DashboardShell userName={data.user.name} onCreate={() => setEditor("new")} onSignOut={logout} navItems={navItems} createLabel="Nueva rutina" quietCreate={isHome} heading={headings[view][0]} description={headings[view][1]}>
    {message && <p role="alert" className="kb-board-alert">{message}</p>}
    {isHome && <nav className="td-switch" aria-label="Vista de hoy">
      <Link href="/" aria-current={view === "today" ? "page" : undefined}>Lista</Link>
      <Link href="/?vista=tablero" aria-current={view === "overview" ? "page" : undefined}>Tablero</Link>
    </nav>}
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
function Empty({ text }: { text: string }) { return <p className="rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] px-5 py-6 text-base leading-7 text-[color:var(--text-secondary)]">{text}</p>; }
function shiftDate(dateKey: string, amount: number) { const [year, month, day] = dateKey.split("-").map(Number); const date = new Date(Date.UTC(year, month - 1, day + amount)); return date.toISOString().slice(0, 10); }
function readableDate(dateKey: string) { return new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${dateKey}T12:00:00`)); }
function mondayOf(dateKey: string) { const date = new Date(`${dateKey}T12:00:00`); const daysFromMonday = (date.getDay() + 6) % 7; return shiftDate(dateKey, -daysFromMonday); }
function readableWeek(start: string) { const end = shiftDate(start, 6); const format = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short" }); return `${format.format(new Date(`${start}T12:00:00`))} – ${format.format(new Date(`${end}T12:00:00`))}`; }
function DailyLane({ tasks, quickTasks, carryOver, onQuickToggle, onToggle, onAdjust, onAdjustDate, onToggleDate, onEdit, router, clockSnapshots }: { tasks: DashboardTask[]; quickTasks: QuickTask[]; carryOver: boolean; onQuickToggle: (task: QuickTask) => void; onToggle: (task: DashboardTask) => void; onAdjust: (task: DashboardTask, count: number) => void; onAdjustDate: (task: DashboardTask, dateKey: string, count: number) => void; onToggleDate: (task: DashboardTask, dateKey: string, completed: boolean) => void; onEdit: (task: DashboardTask) => void; router: { push: (href: string) => void }; clockSnapshots: Array<{ timezone: string; dateKey: string }> }) {
  const selectedDateKey = tasks[0]?.selectedDateKey ?? clockSnapshots[0]?.dateKey ?? new Date().toISOString().slice(0, 10);
  const todayKey = tasks[0]?.todayKey ?? clockSnapshots[0]?.dateKey ?? selectedDateKey;
  const previousDateKey = shiftDate(selectedDateKey, -1); const nextDateKey = shiftDate(selectedDateKey, 1); const isToday = selectedDateKey === todayKey;
  const goTo = (dateKey: string) => router.push(`/daily?date=${dateKey}`);
  return <>
    <QuickTasksSection tasks={quickTasks} selectedDateKey={selectedDateKey} todayKey={todayKey} carryOver={carryOver} onToggle={onQuickToggle} />
    <section>
    <div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div><h2 className="display-type text-4xl text-[color:var(--text-primary)]">Rutinas diarias</h2><p className="mt-3 text-base leading-6 text-[color:var(--text-secondary)]">Tareas para <span className="text-[color:var(--text-primary)]">{isToday ? "hoy" : readableDate(selectedDateKey)}</span>.</p></div>
      <div className="flex max-w-full flex-wrap items-center gap-2 self-start rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-1.5 sm:self-auto" aria-label="Seleccionar día">
        <button type="button" onClick={() => goTo(previousDateKey)} aria-label={`Ver ${readableDate(previousDateKey)}`} className="grid size-11 place-items-center rounded-xl text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">‹</button>
        <button type="button" onClick={() => goTo(selectedDateKey)} aria-current="date" className="min-h-11 min-w-28 rounded-xl px-3 text-center text-sm font-semibold text-[color:var(--text-primary)] transition hover:bg-[color:var(--surface-raised)]"><span className="block text-[10px] uppercase tracking-[.18em] text-[color:var(--accent-soft)]">{isToday ? "Hoy" : "Día elegido"}</span><span className="block capitalize">{readableDate(selectedDateKey)}</span></button>
        <button type="button" onClick={() => goTo(nextDateKey)} disabled={nextDateKey > todayKey} aria-label={`Ver ${readableDate(nextDateKey)}`} className="grid size-11 place-items-center rounded-xl text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-25">›</button>
        {!isToday && <button type="button" onClick={() => router.push("/daily")} className="min-h-11 rounded-xl bg-[color:var(--accent)] px-3 text-xs font-semibold uppercase tracking-[.08em] text-[color:var(--text-primary)] transition hover:bg-[color:var(--accent-soft)]">Hoy</button>}
      </div>
    </div>
    <div className="space-y-4">{tasks.length ? tasks.map((task) => <div key={task.id}><DailyTaskCard task={task} onToggle={onToggle} onAdjust={onAdjust} onEdit={onEdit} /><CompletionChart history={task.history} title={task.title} frequency={task.frequency} targetCount={task.targetCount} todayKey={task.todayKey} startDate={task.startDate} onToggle={(dateKey, completed) => onToggleDate(task, dateKey, completed)} onAdjust={(dateKey, count) => onAdjustDate(task, dateKey, count)} /></div>) : <Empty text="No hay tareas programadas para este día." />}</div>
    </section>
  </>;
}
function DailyTaskCard({ task, onToggle, onAdjust, onEdit }: { task: DashboardTask; onToggle: (task: DashboardTask) => void; onAdjust: (task: DashboardTask, count: number) => void; onEdit: (task: DashboardTask) => void }) {
  const done = task.completedOnSelectedDate; const disabled = !task.canCompleteSelectedDate; const multi = task.targetCount > 1; const offSchedule = !task.scheduledOnSelectedDate; const atTarget = task.completedCountOnSelectedDate >= task.targetCount;
  return <article className={`task-card min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] px-3 py-3 sm:px-5 ${offSchedule ? "opacity-60" : ""}`}><div className="flex items-center gap-3 sm:gap-4">{!multi && <button type="button" onClick={() => onToggle(task)} disabled={disabled} aria-label={disabled ? `${task.title}: aún no disponible` : done ? `Marcar ${task.title} como pendiente` : `Completar ${task.title}`} aria-pressed={done} title={disabled ? "Este día todavía no está disponible en tu zona horaria" : undefined} className={`grid size-11 shrink-0 place-items-center rounded-full border transition ${done ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] text-transparent hover:border-[color:var(--text-primary)] hover:bg-[color:var(--surface-raised)]"} disabled:cursor-not-allowed disabled:opacity-35`}><IconCheck className="size-4" /></button>}{multi ? <button type="button" disabled={disabled || atTarget} onClick={() => onAdjust(task, task.completedCountOnSelectedDate + 1)} aria-label={disabled ? `${task.title}: aún no disponible` : atTarget ? `${task.title}: completada` : `Añadir una repetición de ${task.title}`} className="min-w-0 flex-1 py-2 text-left disabled:cursor-not-allowed"><span className={`block text-base leading-6 sm:text-lg ${done ? "text-[color:var(--text-muted)] line-through" : "text-[color:var(--text-primary)]"}`}>{task.title}</span>{task.description && <span className="mt-1 block truncate text-sm leading-5 text-[color:var(--text-secondary)]">{task.description}</span>}</button> : <div className="min-w-0 flex-1 py-2"><p className={`text-base leading-6 sm:text-lg ${done ? "text-[color:var(--text-muted)] line-through" : "text-[color:var(--text-primary)]"}`}>{task.title}</p>{task.description && <p className="mt-1 truncate text-sm leading-5 text-[color:var(--text-secondary)]">{task.description}</p>}</div>}{multi && <span className="flex shrink-0 items-center gap-2"><span className="text-2xl font-semibold text-[color:var(--text-primary)]" aria-label={`${task.completedCountOnSelectedDate} repeticiones hechas de ${task.targetCount}`}>{task.completedCountOnSelectedDate} <span className="text-[color:var(--text-muted)]">/ {task.targetCount}</span></span><button type="button" disabled={disabled || task.completedCountOnSelectedDate === 0} aria-label={`Disminuir repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedCountOnSelectedDate - 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--line-strong)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">−</button><button type="button" disabled={disabled} aria-label={`Aumentar repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedCountOnSelectedDate + 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--accent)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">+</button></span>}<div className="task-meta flex shrink-0 flex-wrap items-center justify-end gap-3">{offSchedule && <span className="whitespace-nowrap text-xs text-[color:var(--accent-soft)] sm:text-sm">Fuera de tus días</span>}{task.scheduledWeekdays.length ? <span className="max-w-[7rem] text-right text-xs leading-4 text-[color:var(--accent-soft)] sm:max-w-none sm:text-sm">{task.scheduledWeekdays.map((day) => weekdays[day]).join(" · ")}</span> : <span className="text-xs text-[color:var(--accent-soft)] sm:text-sm">Todos los días</span>}{task.reminderTime && <time className="shrink-0 text-sm text-[color:var(--text-secondary)]">{task.reminderTime}</time>}<button type="button" onClick={() => onEdit(task)} className="ghost-link min-h-11 shrink-0 rounded-xl px-3 text-sm underline underline-offset-4 hover:bg-[color:var(--surface-raised)]">Editar</button></div></div></article>;
}
function WeeklyLane({ tasks, onAdjust, onEdit, router, clockSnapshots }: { tasks: DashboardTask[]; onAdjust: (task: DashboardTask, count: number) => void; onEdit: (task: DashboardTask) => void; router: { push: (href: string) => void }; clockSnapshots: Array<{ timezone: string; dateKey: string }> }) {
  const selectedDateKey = tasks[0]?.selectedDateKey ?? clockSnapshots[0]?.dateKey ?? new Date().toISOString().slice(0, 10); const todayKey = tasks[0]?.todayKey ?? clockSnapshots[0]?.dateKey ?? selectedDateKey; const weekStart = mondayOf(selectedDateKey); const currentWeekStart = mondayOf(todayKey); const previousWeek = shiftDate(weekStart, -7); const nextWeek = shiftDate(weekStart, 7); const isCurrentWeek = weekStart === currentWeekStart; const goToWeek = (dateKey: string) => router.push(`/weekly?date=${dateKey}`);
  return <section><div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="display-type text-4xl text-[color:var(--text-primary)]">Metas semanales</h2><p className="mt-3 text-base leading-6 text-[color:var(--text-secondary)]">Semana del <span className="text-[color:var(--text-primary)]">{readableWeek(weekStart)}</span>.</p></div><div className="flex max-w-full flex-wrap items-center gap-2 self-start rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-1.5 sm:self-auto" aria-label="Seleccionar semana"><button type="button" onClick={() => goToWeek(previousWeek)} aria-label={`Ver semana del ${readableWeek(previousWeek)}`} className="grid size-11 place-items-center rounded-xl text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">‹</button><span aria-live="polite" className="min-w-32 text-center text-sm font-semibold capitalize text-[color:var(--text-primary)]">{readableWeek(weekStart)}</span><button type="button" onClick={() => goToWeek(nextWeek)} disabled={nextWeek > currentWeekStart} aria-label={`Ver semana del ${readableWeek(nextWeek)}`} className="grid size-11 place-items-center rounded-xl text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-25">›</button>{!isCurrentWeek && <button type="button" onClick={() => goToWeek(todayKey)} className="min-h-11 rounded-xl bg-[color:var(--accent)] px-3 text-xs font-semibold uppercase tracking-[.08em] text-[color:var(--text-primary)] transition hover:bg-[color:var(--accent-soft)]">Hoy</button>}</div></div><div className="space-y-4">{tasks.length ? tasks.map((task) => <div key={task.id}><WeeklyTaskCard task={task} onAdjust={onAdjust} onEdit={onEdit} /><CompletionChart history={task.history} title={task.title} frequency="WEEKLY" todayKey={task.todayKey} startDate={task.startDate} onToggle={() => undefined} /></div>) : <Empty text="No hay tareas programadas para esta semana." />}</div></section>;
}
function WeeklyTaskCard({ task, onAdjust, onEdit }: { task: DashboardTask; onAdjust: (task: DashboardTask, count: number) => void; onEdit: (task: DashboardTask) => void }) { const disabled = !task.canEditSelectedWeek; return <article className="task-card min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] px-3 py-3 transition-colors duration-200 hover:border-[color:var(--line-strong)] sm:px-5"><div className="flex items-center gap-3 sm:gap-4"><div className="min-w-0 flex-1 py-2"><p className="text-base leading-6 text-[color:var(--text-primary)] sm:text-lg">{task.title}</p>{task.description && <p className="mt-1 truncate text-sm leading-5 text-[color:var(--text-secondary)]">{task.description}</p>}</div><div className="flex shrink-0 items-center gap-2"><span className="text-2xl font-semibold text-[color:var(--text-primary)]" aria-label={`${task.completedInSelectedWeek} repeticiones hechas de ${task.targetCount}`}>{task.completedInSelectedWeek} <span className="text-[color:var(--text-muted)]">/ {task.targetCount}</span></span><button type="button" disabled={disabled || task.completedInSelectedWeek === 0} aria-label={`Disminuir repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedInSelectedWeek - 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--line-strong)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">−</button><button type="button" disabled={disabled} aria-label={`Aumentar repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedInSelectedWeek + 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--accent)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">+</button><button type="button" onClick={() => onEdit(task)} className="ghost-link min-h-11 shrink-0 rounded-xl px-3 text-sm underline underline-offset-4 hover:bg-[color:var(--surface-raised)]">Editar</button></div></div>{!task.canEditSelectedWeek && <p className="mt-2 text-xs text-[color:var(--text-muted)]">Esta semana todavía no está disponible para editar.</p>}</article>; }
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
