"use client";

import { useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { createTask, setDailyCompletionCount, setTaskCompletion, setWeeklyCompletionCount, updateTask } from "@/app/actions/tasks";
import { setQuickTaskCompletion } from "@/app/actions/quick-tasks";
import { signOut } from "@/lib/auth-client";
import { DashboardShell } from "@/components/DashboardShell";
import { ProgressWidget } from "@/components/board/ProgressWidget";
import { CompletionChart, type TaskHistory } from "@/components/CompletionCharts";
import { IconCalendar, IconCheck, IconHistory, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { QuickTasksSection, type QuickTask } from "@/components/QuickTasksSection";
import { playCompletionSound } from "@/lib/completion-sound";
import { nextCompletionCount } from "@/lib/board-logic";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";
import type { PaymentPendingSummary } from "@/lib/payment-types";
import type { SubtaskTreeNode } from "@/lib/subtask-logic";
import "@/app/board.css";

type Progress = { completed: number; target: number; percentage: number; isComplete: boolean };
type DashboardTask = { id: string; type: "ROUTINE"; title: string; description: string | null; frequency: "DAILY" | "WEEKLY"; targetCount: number; scheduledWeekdays: number[]; reminderTime: string | null; timezone: string; startDate: string; todayKey: string; completedToday: boolean; selectedDateKey: string; completedOnSelectedDate: boolean; completedCountOnSelectedDate: number; canCompleteSelectedDate: boolean; scheduledOnSelectedDate: boolean; selectedWeekStart: string; completedInSelectedWeek: number; canEditSelectedWeek: boolean; progress: { daily: Progress; weekly: Progress }; history?: TaskHistory };
type DashboardProject = { id: string; title: string; description: string | null; type: "PROJECT"; frequency: null; startDate: string; completed: boolean; subtasks: SubtaskTreeNode[]; progress: Progress };
type DashboardEvent = { id: string; title: string; description: string | null; type: "EVENT"; mode: "MANUAL" | "AUTOMATIC"; duration: number; failurePolicy: "STOP" | "CONTINUE"; timezone: string; startDate: string; todayKey: string; days: Array<{ dateKey: string; status: "PENDING" | "UPCOMING" | "COMPLETED" | "FAILED" | "BLOCKED"; outcome: "COMPLETED" | "FAILED" | null }> };
type DashboardData = { user: { name: string; email: string }; clockSnapshots: Array<{ timezone: string; dateKey: string }>; progress: { daily: Progress; weekly: Progress }; tasks: DashboardTask[]; projects: DashboardProject[]; events: DashboardEvent[]; quickTasks: QuickTask[]; quickTaskCarryOver: boolean; payments: PaymentPendingSummary };
type View = "overview" | "daily" | "weekly";
const weekdays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
type BoardStatus = "pending" | "active" | "done";
type BoardItem =
  | { key: string; id: string; title: string; type: "DAILY"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: boolean; task: DashboardTask }
  | { key: string; id: string; title: string; type: "PROJECT"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: false; project: DashboardProject }
  | { key: string; id: string; title: string; type: "QUICK"; status: BoardStatus; count: number; target: number; dateLabel: string; draggable: boolean; quickTask: QuickTask };

export default function DashboardClient({ data, view }: { data: DashboardData; view: View }) {
  const router = useRouter(); const [editor, setEditor] = useState<DashboardTask | "new" | null>(null); const [message, setMessage] = useState(""); const [weeklyBusy, setWeeklyBusy] = useState<string | null>(null); const [dailyBusy, setDailyBusy] = useState<string | null>(null); const [boardBusy, setBoardBusy] = useState<string | null>(null);
  const daily = data.tasks.filter((task) => task.frequency === "DAILY"); const weekly = data.tasks.filter((task) => task.frequency === "WEEKLY");
  function toggleAtDate(task: DashboardTask, dateKey: string, completed: boolean) { setMessage(""); if (dateKey > task.todayKey) return; void setTaskCompletion({ taskId: task.id, dateKey, completed: !completed }).then((result) => { if (result.completed && !completed) playCompletionSound(); router.refresh(); }).catch(() => setMessage("No pudimos actualizar la tarea. Inténtalo de nuevo.")); }
  function toggle(task: DashboardTask) { if (!task.canCompleteSelectedDate) return; toggleAtDate(task, task.selectedDateKey, task.completedOnSelectedDate); }
  async function adjustWeekly(task: DashboardTask, count: number) { if (!task.canEditSelectedWeek || weeklyBusy === task.id) return; const nextCount = Math.max(0, count); setMessage(""); setWeeklyBusy(task.id); try { await setWeeklyCompletionCount({ taskId: task.id, weekStart: task.selectedWeekStart, count: nextCount }); if (nextCount > task.completedInSelectedWeek) playCompletionSound(); router.refresh(); } catch { setMessage("No pudimos actualizar las repeticiones. Inténtalo de nuevo."); } finally { setWeeklyBusy(null); } }
  async function adjustDailyAtDate(task: DashboardTask, dateKey: string, count: number) { if (dateKey > task.todayKey || dailyBusy === task.id) return; const nextCount = Math.max(0, count); setMessage(""); setDailyBusy(task.id); try { await setDailyCompletionCount({ taskId: task.id, dateKey, count: nextCount }); if (nextCount >= task.targetCount && nextCount > 0) playCompletionSound(); router.refresh(); } catch { setMessage("No pudimos actualizar las repeticiones. Inténtalo de nuevo."); } finally { setDailyBusy(null); } }
  async function adjustDaily(task: DashboardTask, count: number) { return adjustDailyAtDate(task, task.selectedDateKey, count); }
  async function adjustBoardDaily(item: Extract<BoardItem, { type: "DAILY" }>, count: number) {
    if (boardBusy) return;
    const nextCount = Math.min(item.target, Math.max(0, count));
    setBoardBusy(item.key);
    setMessage("");
    try {
      await setDailyCompletionCount({ taskId: item.id, dateKey: item.task.todayKey, count: nextCount });
      if (nextCount >= item.target && nextCount > item.count) playCompletionSound();
      router.refresh();
    } catch {
      setMessage("No pudimos actualizar las repeticiones. Inténtalo de nuevo.");
    } finally {
      setBoardBusy(null);
    }
  }
  async function moveBoardItem(item: BoardItem, destination: BoardStatus) {
    if (!item.draggable || item.status === destination || boardBusy) return;
    setBoardBusy(item.key);
    setMessage("");
    try {
      if (item.type === "QUICK") {
        await setQuickTaskCompletion({ taskId: item.id, dateKey: item.quickTask.dateKey, completed: destination === "done" });
        if (destination === "done") playCompletionSound();
      } else if (item.type === "DAILY") {
        const count = nextCompletionCount(item.count, item.target, destination);
        await setDailyCompletionCount({ taskId: item.id, dateKey: item.task.todayKey, count });
        if (destination === "done" && count < item.target) {
          setMessage(`Sumaste una repetición. Te faltan ${item.target - count}.`);
        } else if (destination === "done") {
          playCompletionSound();
        }
      }
      router.refresh();
    } catch {
      setMessage("No pudimos mover la tarea. Inténtalo de nuevo.");
    } finally {
      setBoardBusy(null);
    }
  }
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }
  const navItems = [{ label: "Resumen", href: "/", active: view === "overview", icon: <IconHome className="size-5" /> }, { label: "Diarias", href: "/daily", active: view === "daily", icon: <IconCalendar className="size-5" /> }, { label: "Semanales", href: "/weekly", active: view === "weekly", icon: <IconCalendar className="size-5" /> }, { label: "Proyectos", href: "/projects", active: false, icon: <IconTarget className="size-5" /> }, { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> }, { label: "Pagos", href: "/pagos", active: false, icon: <IconWallet className="size-5" /> }, { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> }];
  const overview = <KanbanBoard data={data} busyKey={boardBusy} onCreate={() => setEditor("new")} onEdit={setEditor} onMove={moveBoardItem} onAdjustDaily={adjustBoardDaily} />;
  const content = view === "overview" ? overview : view === "daily" ? <DailyLane tasks={daily} quickTasks={data.quickTasks} carryOver={data.quickTaskCarryOver} onToggle={toggle} onAdjust={adjustDaily} onAdjustDate={adjustDailyAtDate} busyTaskId={dailyBusy} onToggleDate={(task, dateKey, completed) => toggleAtDate(task, dateKey, completed)} onEdit={setEditor} router={router} clockSnapshots={data.clockSnapshots} /> : <WeeklyLane tasks={weekly} onAdjust={adjustWeekly} busyTaskId={weeklyBusy} onEdit={setEditor} router={router} clockSnapshots={data.clockSnapshots} />;
  const headings: Record<View, [string, string]> = { overview: ["Un paso cada día", "Pequeñas acciones, repetidas con calma, construyen la vida que quieres."], daily: ["Hoy cuenta", "Elige un paso pequeño y hazlo tuyo."], weekly: ["Mira más lejos", "Tus metas semanales toman forma con constancia."] };
  return <DashboardShell userName={data.user.name} onCreate={() => setEditor("new")} onSignOut={logout} navItems={navItems} createLabel="Nueva tarea" heading={headings[view][0]} description={headings[view][1]}>{message && <p role="alert" className="kb-board-alert">{message}</p>}{content}{editor && <TaskEditor task={editor === "new" ? undefined : editor} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); router.refresh(); }} />}</DashboardShell>;
}

function KanbanBoard({ data, busyKey, onCreate, onEdit, onMove, onAdjustDaily }: { data: DashboardData; busyKey: string | null; onCreate: () => void; onEdit: (task: DashboardTask) => void; onMove: (item: BoardItem, destination: BoardStatus) => void; onAdjustDaily: (item: Extract<BoardItem, { type: "DAILY" }>, count: number) => void }) {
  const [filter, setFilter] = useState("");
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<BoardStatus | null>(null);
  const todayKey = data.clockSnapshots[0]?.dateKey ?? data.tasks[0]?.todayKey ?? data.quickTasks[0]?.todayKey ?? new Date().toISOString().slice(0, 10);
  const items: BoardItem[] = [
    ...data.tasks.filter((task) => task.frequency === "DAILY").map((task): BoardItem => {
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
      <ProgressWidget label="Hoy" progress={data.progress.daily} />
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
            {key === "pending" && <button className="kb-add-button" type="button" onClick={onCreate} aria-label="Añadir tarea">+</button>}
          </header>
          <div className="kb-column-content">
            {columnItems.length === 0 ? <div className="kb-empty">
              <p>{filter ? "No hay coincidencias." : key === "done" ? "Aquí aparecerán tus tareas completadas." : "No hay tareas en esta columna."}</p>
              {key === "pending" && !filter && <button className="ui-button-ghost kb-empty-button" type="button" onClick={onCreate}>+ Nueva tarea</button>}
            </div> : columnItems.map((item, index) => {
              const isBusy = busyKey === item.key;
              return <article key={item.key}
                className={`kb-card kb-status-${item.status} ui-enter ${draggingKey === item.key ? "kb-is-dragging" : ""}`}
                style={{ "--i": index } as CSSProperties}
                draggable={item.draggable && !isBusy}
                aria-busy={isBusy}
                inert={isBusy}
                title={item.type === "PROJECT" ? "El progreso depende de sus tareas; no se puede mover desde aquí." : !item.draggable ? "Esta tarea no se puede editar en la fecha seleccionada." : undefined}
                onDragStart={(event) => dragStart(event, item)}
                onDragEnd={() => { setDraggingKey(null); setOverStatus(null); }}>
                <div className="kb-card-top">
                  <span className={`ui-chip ${item.status === "done" ? "ui-chip-success" : item.status === "active" ? "ui-chip-accent" : "ui-chip-warm"}`}>{item.type === "DAILY" ? "Diaria" : item.type === "PROJECT" ? "Proyecto" : "Rápida"}</span>
                  <details className="kb-menu">
                    <summary aria-label={`Acciones de ${item.title}`} aria-disabled={isBusy}>⋯</summary>
                    <div className="kb-menu-panel">
                      {item.draggable && statuses.filter((option) => canMoveTo(item, option.key)).map((option) => <button key={option.key} type="button" disabled={isBusy || item.status === option.key} aria-label={`Mover ${item.title} a ${option.title}`} onClick={(event) => { closeMenu(event); onMove(item, option.key); }}>{option.title}</button>)}
                      {item.type === "DAILY" ? <button type="button" disabled={isBusy} onClick={(event) => { closeMenu(event); onEdit(item.task); }}>Editar</button> : item.type === "QUICK" ? <a href="/daily" title="Abre Diarias para editar esta tarea">Editar</a> : <a href={`/projects/${item.project.id}`} onClick={closeMenu}>Abrir proyecto</a>}
                    </div>
                  </details>
                </div>
                <div className="kb-card-body">
                  {item.type === "DAILY" ?
                    <button className="kb-card-title kb-card-title-button" type="button" disabled={isBusy} onClick={() => onEdit(item.task)}>{item.title}</button> :
                    <a className="kb-card-title" href={item.type === "PROJECT" ? `/projects/${item.project.id}` : "/daily"}>{item.title}</a>}
                  <div className="kb-progress-copy">
                    <span>Progreso</span>
                    {item.type === "DAILY" && item.target > 1 ?
                      <div className="kb-stepper" role="group" aria-label={`Repeticiones de ${item.title}`}>
                        <button type="button" disabled={isBusy || item.count <= 0} aria-label={`Restar una repetición a ${item.title}`} onClick={() => onAdjustDaily(item, item.count - 1)}>−</button>
                        <span className="kb-stepper-count" aria-live="polite">{item.count}/{item.target}</span>
                        <button type="button" disabled={isBusy || item.count >= item.target} aria-label={`Sumar una repetición a ${item.title}`} onClick={() => onAdjustDaily(item, item.count + 1)}>+</button>
                      </div> :
                      <strong>{item.count}<span>/{item.target}</span></strong>}
                  </div>
                  <div className="kb-progress-track" role="progressbar" aria-label={`Progreso de ${item.title}`} aria-valuemin={0} aria-valuemax={Math.max(1, item.target)} aria-valuenow={Math.min(item.count, item.target)}>
                    <span style={{ width: `${item.target ? Math.min(100, (item.count / item.target) * 100) : 0}%` }} />
                  </div>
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
function DailyLane({ tasks, quickTasks, carryOver, onToggle, onAdjust, onAdjustDate, busyTaskId, onToggleDate, onEdit, router, clockSnapshots }: { tasks: DashboardTask[]; quickTasks: QuickTask[]; carryOver: boolean; onToggle: (task: DashboardTask) => void; onAdjust: (task: DashboardTask, count: number) => void; onAdjustDate: (task: DashboardTask, dateKey: string, count: number) => void; busyTaskId: string | null; onToggleDate: (task: DashboardTask, dateKey: string, completed: boolean) => void; onEdit: (task: DashboardTask) => void; router: { push: (href: string) => void }; clockSnapshots: Array<{ timezone: string; dateKey: string }> }) {
  const selectedDateKey = tasks[0]?.selectedDateKey ?? clockSnapshots[0]?.dateKey ?? new Date().toISOString().slice(0, 10);
  const todayKey = tasks[0]?.todayKey ?? clockSnapshots[0]?.dateKey ?? selectedDateKey;
  const previousDateKey = shiftDate(selectedDateKey, -1); const nextDateKey = shiftDate(selectedDateKey, 1); const isToday = selectedDateKey === todayKey;
  const goTo = (dateKey: string) => router.push(`/daily?date=${dateKey}`);
  return <>
    <QuickTasksSection tasks={quickTasks} selectedDateKey={selectedDateKey} todayKey={todayKey} carryOver={carryOver} />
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
    <div className="space-y-4">{tasks.length ? tasks.map((task) => <div key={task.id}><DailyTaskCard task={task} busy={busyTaskId === task.id} onToggle={onToggle} onAdjust={onAdjust} onEdit={onEdit} /><CompletionChart history={task.history} title={task.title} frequency={task.frequency} targetCount={task.targetCount} todayKey={task.todayKey} startDate={task.startDate} onToggle={(dateKey, completed) => onToggleDate(task, dateKey, completed)} onAdjust={(dateKey, count) => onAdjustDate(task, dateKey, count)} /></div>) : <Empty text="No hay tareas programadas para este día." />}</div>
    </section>
  </>;
}
function DailyTaskCard({ task, busy, onToggle, onAdjust, onEdit }: { task: DashboardTask; busy: boolean; onToggle: (task: DashboardTask) => void; onAdjust: (task: DashboardTask, count: number) => void; onEdit: (task: DashboardTask) => void }) {
  const done = task.completedOnSelectedDate; const disabled = !task.canCompleteSelectedDate; const multi = task.targetCount > 1; const stepperDisabled = disabled || busy; const offSchedule = !task.scheduledOnSelectedDate; const atTarget = task.completedCountOnSelectedDate >= task.targetCount;
  return <article className={`task-card min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] px-3 py-3 sm:px-5 ${offSchedule ? "opacity-60" : ""}`}><div className="flex items-center gap-3 sm:gap-4">{!multi && <button type="button" onClick={() => onToggle(task)} disabled={disabled} aria-label={disabled ? `${task.title}: aún no disponible` : done ? `Marcar ${task.title} como pendiente` : `Completar ${task.title}`} aria-pressed={done} title={disabled ? "Este día todavía no está disponible en tu zona horaria" : undefined} className={`grid size-11 shrink-0 place-items-center rounded-full border transition ${done ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] text-transparent hover:border-[color:var(--text-primary)] hover:bg-[color:var(--surface-raised)]"} disabled:cursor-not-allowed disabled:opacity-35`}><IconCheck className="size-4" /></button>}{multi ? <button type="button" disabled={disabled || busy} onClick={() => onAdjust(task, atTarget ? 0 : task.completedCountOnSelectedDate + 1)} aria-label={disabled ? `${task.title}: aún no disponible` : atTarget ? `Reiniciar repeticiones de ${task.title}` : `Añadir una repetición de ${task.title}`} className="min-w-0 flex-1 py-2 text-left disabled:cursor-not-allowed"><span className={`block text-base leading-6 sm:text-lg ${done ? "text-[color:var(--text-muted)] line-through" : "text-[color:var(--text-primary)]"}`}>{task.title}</span>{task.description && <span className="mt-1 block truncate text-sm leading-5 text-[color:var(--text-secondary)]">{task.description}</span>}</button> : <div className="min-w-0 flex-1 py-2"><p className={`text-base leading-6 sm:text-lg ${done ? "text-[color:var(--text-muted)] line-through" : "text-[color:var(--text-primary)]"}`}>{task.title}</p>{task.description && <p className="mt-1 truncate text-sm leading-5 text-[color:var(--text-secondary)]">{task.description}</p>}</div>}{multi && <span className="flex shrink-0 items-center gap-2"><span className="text-2xl font-semibold text-[color:var(--text-primary)]" aria-label={`${task.completedCountOnSelectedDate} repeticiones hechas de ${task.targetCount}`}>{task.completedCountOnSelectedDate} <span className="text-[color:var(--text-muted)]">/ {task.targetCount}</span></span><button type="button" disabled={stepperDisabled || task.completedCountOnSelectedDate === 0} aria-label={`Disminuir repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedCountOnSelectedDate - 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--line-strong)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">−</button><button type="button" disabled={stepperDisabled} aria-label={`Aumentar repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedCountOnSelectedDate + 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--accent)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">+</button></span>}<div className="task-meta flex shrink-0 flex-wrap items-center justify-end gap-3">{offSchedule && <span className="whitespace-nowrap text-xs text-[color:var(--accent-soft)] sm:text-sm">Fuera de tus días</span>}{task.scheduledWeekdays.length ? <span className="max-w-[7rem] text-right text-xs leading-4 text-[color:var(--accent-soft)] sm:max-w-none sm:text-sm">{task.scheduledWeekdays.map((day) => weekdays[day]).join(" · ")}</span> : <span className="text-xs text-[color:var(--accent-soft)] sm:text-sm">Todos los días</span>}{task.reminderTime && <time className="shrink-0 text-sm text-[color:var(--text-secondary)]">{task.reminderTime}</time>}<button type="button" onClick={() => onEdit(task)} className="ghost-link min-h-11 shrink-0 rounded-xl px-3 text-sm underline underline-offset-4 hover:bg-[color:var(--surface-raised)]">Editar</button></div></div></article>;
}
function WeeklyLane({ tasks, onAdjust, busyTaskId, onEdit, router, clockSnapshots }: { tasks: DashboardTask[]; onAdjust: (task: DashboardTask, count: number) => void; busyTaskId: string | null; onEdit: (task: DashboardTask) => void; router: { push: (href: string) => void }; clockSnapshots: Array<{ timezone: string; dateKey: string }> }) {
  const selectedDateKey = tasks[0]?.selectedDateKey ?? clockSnapshots[0]?.dateKey ?? new Date().toISOString().slice(0, 10); const todayKey = tasks[0]?.todayKey ?? clockSnapshots[0]?.dateKey ?? selectedDateKey; const weekStart = mondayOf(selectedDateKey); const currentWeekStart = mondayOf(todayKey); const previousWeek = shiftDate(weekStart, -7); const nextWeek = shiftDate(weekStart, 7); const isCurrentWeek = weekStart === currentWeekStart; const goToWeek = (dateKey: string) => router.push(`/weekly?date=${dateKey}`);
  return <section><div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="display-type text-4xl text-[color:var(--text-primary)]">Metas semanales</h2><p className="mt-3 text-base leading-6 text-[color:var(--text-secondary)]">Semana del <span className="text-[color:var(--text-primary)]">{readableWeek(weekStart)}</span>.</p></div><div className="flex max-w-full flex-wrap items-center gap-2 self-start rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-1.5 sm:self-auto" aria-label="Seleccionar semana"><button type="button" onClick={() => goToWeek(previousWeek)} aria-label={`Ver semana del ${readableWeek(previousWeek)}`} className="grid size-11 place-items-center rounded-xl text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">‹</button><span aria-live="polite" className="min-w-32 text-center text-sm font-semibold capitalize text-[color:var(--text-primary)]">{readableWeek(weekStart)}</span><button type="button" onClick={() => goToWeek(nextWeek)} disabled={nextWeek > currentWeekStart} aria-label={`Ver semana del ${readableWeek(nextWeek)}`} className="grid size-11 place-items-center rounded-xl text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-25">›</button>{!isCurrentWeek && <button type="button" onClick={() => goToWeek(todayKey)} className="min-h-11 rounded-xl bg-[color:var(--accent)] px-3 text-xs font-semibold uppercase tracking-[.08em] text-[color:var(--text-primary)] transition hover:bg-[color:var(--accent-soft)]">Hoy</button>}</div></div><div className="space-y-4">{tasks.length ? tasks.map((task) => <div key={task.id}><WeeklyTaskCard task={task} busy={busyTaskId === task.id} onAdjust={onAdjust} onEdit={onEdit} /><CompletionChart history={task.history} title={task.title} frequency="WEEKLY" todayKey={task.todayKey} startDate={task.startDate} onToggle={() => undefined} /></div>) : <Empty text="No hay tareas programadas para esta semana." />}</div></section>;
}
function WeeklyTaskCard({ task, busy, onAdjust, onEdit }: { task: DashboardTask; busy: boolean; onAdjust: (task: DashboardTask, count: number) => void; onEdit: (task: DashboardTask) => void }) { const disabled = !task.canEditSelectedWeek || busy; return <article className="task-card min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] px-3 py-3 transition-colors duration-200 hover:border-[color:var(--line-strong)] sm:px-5"><div className="flex items-center gap-3 sm:gap-4"><div className="min-w-0 flex-1 py-2"><p className="text-base leading-6 text-[color:var(--text-primary)] sm:text-lg">{task.title}</p>{task.description && <p className="mt-1 truncate text-sm leading-5 text-[color:var(--text-secondary)]">{task.description}</p>}</div><div className="flex shrink-0 items-center gap-2"><span className="text-2xl font-semibold text-[color:var(--text-primary)]" aria-label={`${task.completedInSelectedWeek} repeticiones hechas de ${task.targetCount}`}>{task.completedInSelectedWeek} <span className="text-[color:var(--text-muted)]">/ {task.targetCount}</span></span><button type="button" disabled={disabled || task.completedInSelectedWeek === 0} aria-label={`Disminuir repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedInSelectedWeek - 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--line-strong)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">−</button><button type="button" disabled={disabled} aria-label={`Aumentar repeticiones de ${task.title}`} onClick={() => onAdjust(task, task.completedInSelectedWeek + 1)} className="grid size-11 place-items-center rounded-xl border border-[color:var(--accent)] text-xl text-[color:var(--secondary)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30">+</button><button type="button" onClick={() => onEdit(task)} className="ghost-link min-h-11 shrink-0 rounded-xl px-3 text-sm underline underline-offset-4 hover:bg-[color:var(--surface-raised)]">Editar</button></div></div>{!task.canEditSelectedWeek && <p className="mt-2 text-xs text-[color:var(--text-muted)]">Esta semana todavía no está disponible para editar.</p>}</article>; }
function TaskEditor({ task, onClose, onSaved }: { task?: DashboardTask; onClose: () => void; onSaved: () => void }) {
  const timezone = task ? task.timezone : Intl.DateTimeFormat().resolvedOptions().timeZone; const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY">(task ? task.frequency : "DAILY"); const [days, setDays] = useState<number[]>(task ? task.scheduledWeekdays : []); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const titleRef = useRef<HTMLInputElement>(null); useDialogKeyboard<HTMLDivElement>(onClose, titleRef);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setBusy(true); setError(""); const form = new FormData(event.currentTarget); const common = { title: String(form.get("title")), description: String(form.get("description") || ""), reminderTime: String(form.get("reminderTime") || "") || null, timezone: String(form.get("timezone")), startDate: String(form.get("startDate")) }; const values = { ...common, type: "ROUTINE" as const, frequency, targetCount: Number(form.get("targetCount")) || 1, scheduledWeekdays: frequency === "DAILY" ? days : [] }; try { if (task) await updateTask(task.id, values); else await createTask(values); onSaved(); } catch { setError("Revisa el título y los datos de la tarea."); } finally { setBusy(false); } }
  return <div data-lenis-prevent className="task-editor fixed inset-0 z-50 overflow-y-auto bg-[color:var(--canvas)]/95 px-4 py-8 sm:px-6 sm:py-12" role="dialog" aria-modal="true" aria-labelledby="editor-title"><form onSubmit={submit} className="mx-auto w-full max-w-xl rounded-[var(--radius-lg)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-5 shadow-[var(--shadow-soft)] sm:p-8"><p className="text-xs font-semibold uppercase tracking-[.2em] text-[color:var(--accent-soft)]">{task ? "Editar" : "Nueva tarea"}</p><h2 id="editor-title" className="display-type mt-5 text-5xl text-[color:var(--text-primary)]">Un paso posible.</h2><label className="mt-8 block text-base text-[color:var(--text-secondary)]">Título<input ref={titleRef} autoFocus name="title" required defaultValue={task?.title} className="mt-3 h-14 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-lg text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]" /></label><label className="mt-8 block text-base text-[color:var(--text-secondary)]">Descripción <span className="text-[color:var(--text-muted)]">(opcional)</span><textarea name="description" rows={2} defaultValue={task?.description || ""} className="mt-3 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 py-3 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]" /></label><label className="mt-8 block text-base text-[color:var(--text-secondary)]">Recordatorio <span className="text-[color:var(--text-muted)]">(opcional)</span><input name="reminderTime" type="time" defaultValue={task?.reminderTime || ""} className="mt-3 h-12 rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]" /></label><label className="mt-8 block text-base text-[color:var(--text-secondary)]">Zona horaria<input name="timezone" defaultValue={timezone} className="mt-3 h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]" /></label><label className="mt-8 block text-base text-[color:var(--text-secondary)]">Fecha de inicio<input name="startDate" type="date" required defaultValue={task?.startDate} className="mt-3 h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]" /></label><fieldset className="mt-8"><legend className="text-base text-[color:var(--text-secondary)]">Frecuencia</legend><div className="mt-3 flex gap-6"><label><input type="radio" checked={frequency === "DAILY"} onChange={() => setFrequency("DAILY")} className="mr-2 accent-[var(--accent)]" />Diaria</label><label><input type="radio" checked={frequency === "WEEKLY"} onChange={() => setFrequency("WEEKLY")} className="mr-2 accent-[var(--accent)]" />Semanal</label></div></fieldset>{frequency === "DAILY" && <fieldset className="mt-8"><legend className="text-base text-[color:var(--text-secondary)]">Días programados</legend><div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">{weekdays.map((day, index) => <label key={day} className="flex min-h-11 items-center justify-center rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] px-2 text-sm transition-colors hover:bg-[color:var(--surface-raised)]"><input type="checkbox" checked={days.includes(index)} onChange={() => setDays((current) => current.includes(index) ? current.filter((item) => item !== index) : [...current, index])} className="mr-1 accent-[var(--accent)]" />{day}</label>)}</div></fieldset>}{frequency === "DAILY" && <label className="mt-8 block text-base text-[color:var(--text-secondary)]">Repeticiones por día<input name="targetCount" type="number" min="1" defaultValue={task ? task.targetCount : 1} className="mt-3 h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]" /></label>}{frequency === "WEEKLY" && <label className="mt-8 block text-base text-[color:var(--text-secondary)]">Repeticiones por semana<input name="targetCount" type="number" min="1" defaultValue={task ? task.targetCount : 1} className="mt-3 h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]" /></label>}{error && <p role="alert" className="mt-6 text-[color:var(--danger)]">{error}</p>}<div className="mt-10 flex justify-end gap-4"><button type="button" onClick={onClose} className="ghost-link min-h-12 px-4">Cancelar</button><button type="submit" disabled={busy} className="iris-button min-h-12 px-5 text-sm font-semibold uppercase tracking-[.08em]">{busy ? "Guardando…" : "Guardar"}</button></div></form></div>;
}
