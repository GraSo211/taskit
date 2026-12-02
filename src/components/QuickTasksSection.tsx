"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { createQuickTask, deleteQuickTask, setQuickTaskCarryOver, setQuickTaskCompletion, updateQuickTask } from "@/app/actions/quick-tasks";
import { IconCheck } from "@/components/icons";
import { playCompletionSound } from "@/lib/completion-sound";

export type QuickTask = {
  id: string;
  title: string;
  reminderTime: string | null;
  dateKey: string;
  startDate: string;
  completed: boolean;
  carried: boolean;
  todayKey: string;
};

export function QuickTasksSection({ tasks, selectedDateKey, todayKey, carryOver }: { tasks: QuickTask[]; selectedDateKey: string; todayKey: string; carryOver: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [carryBusy, setCarryBusy] = useState(false);
  const [optimisticCarry, setOptimisticCarry] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [addedConfirmation, setAddedConfirmation] = useState("");
  const carryEnabled = optimisticCarry !== null && optimisticCarry !== carryOver ? optimisticCarry : carryOver;
  const completedCount = tasks.filter((task) => task.completed).length;
  const selectedDateLabel = selectedDateKey === todayKey ? "hoy" : `el ${new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${selectedDateKey}T12:00:00`))}`;

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const addedDateKey = String(formData.get("dateKey") || selectedDateKey);
    const cleanTitle = title.trim();
    if (!cleanTitle || busy) return;
    setAddedConfirmation("");
    setBusy(true);
    setError("");
    try {
      await createQuickTask({
        title: cleanTitle,
        reminderTime: time || undefined,
        dateKey: addedDateKey,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      form.reset();
      setTitle("");
      setTime("");
      if (addedDateKey !== selectedDateKey) {
        const readableDate = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${addedDateKey}T12:00:00`));
        setAddedConfirmation(`Añadida para el ${readableDate}.`);
      }
      router.refresh();
    } catch {
      setError("No pudimos añadir la tarea. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCarryOver() {
    if (carryBusy) return;
    const enabled = !carryEnabled;
    setOptimisticCarry(enabled);
    setCarryBusy(true);
    setError("");
    try {
      await setQuickTaskCarryOver({ enabled });
      router.refresh();
    } catch {
      setOptimisticCarry(null);
      setError("No pudimos guardar este ajuste. Inténtalo de nuevo.");
    } finally {
      setCarryBusy(false);
    }
  }

  return (
    <section aria-labelledby="quick-tasks-heading" className="mb-12 border-b border-[color:var(--line)] pb-10">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-[color:var(--secondary)]">Sin rutina</p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id="quick-tasks-heading" className="display-type text-3xl text-[color:var(--text-primary)] sm:text-4xl">Del momento</h2>
          <span aria-live="polite" className="text-sm tabular-nums text-[color:var(--text-muted)]">{completedCount} de {tasks.length}</span>
        </div>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[color:var(--text-secondary)]">Lo que surge y no forma parte de tu rutina. Tareas para {selectedDateLabel}.</p>
      </header>

      {error && <p role="alert" className="mb-4 rounded-[var(--radius-sm)] border border-[color:var(--danger)]/40 bg-[color:var(--surface)] px-4 py-3 text-sm text-[color:var(--danger)]">{error}</p>}

      <div className="mb-5 flex flex-wrap items-start gap-3 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-4">
        <button
          type="button"
          role="switch"
          aria-checked={carryEnabled}
          aria-labelledby="quick-task-carry-label"
          aria-describedby="quick-task-carry-help"
          disabled={carryBusy}
          onClick={toggleCarryOver}
          className="grid size-11 shrink-0 place-items-center disabled:cursor-wait disabled:opacity-60"
        >
          <span aria-hidden="true" className={`relative grid h-7 w-12 items-center rounded-full border p-1 transition-colors ${carryEnabled ? "border-[color:var(--accent)] bg-[color:var(--accent)]" : "border-[color:var(--line-strong)] bg-[color:var(--surface)]"}`}>
            <span className={`size-4 rounded-full bg-[color:var(--text-primary)] transition-transform motion-reduce:transition-none ${carryEnabled ? "translate-x-5" : "translate-x-0"}`} />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p id="quick-task-carry-label" className="text-sm font-medium text-[color:var(--text-primary)]">Traer los pendientes de días anteriores</p>
          <p id="quick-task-carry-help" className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">Activado: los pendientes de los últimos días siguen apareciendo hasta que los completes. Desactivado: si no completas una tarea ese día, deja de aparecer al cambiar de día.</p>
        </div>
      </div>

      <form onSubmit={addTask} className="grid min-w-0 gap-3 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] p-4 sm:grid-cols-[minmax(0,1fr)_9rem_10rem_auto] sm:items-end sm:p-5">
        <label htmlFor="quick-task-new-title" className="min-w-0 text-xs font-medium text-[color:var(--text-secondary)]">
          Tarea
          <input
            id="quick-task-new-title"
            value={title}
            onChange={(event) => { setTitle(event.target.value); setAddedConfirmation(""); }}
            disabled={busy}
            placeholder="Hacer el ejercicio de la página 19"
            maxLength={120}
            className="mt-2 h-12 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-3 text-sm text-[color:var(--text-primary)] placeholder:text-[color:var(--text-muted)]"
          />
        </label>
        <label htmlFor="quick-task-new-time" className="text-xs font-medium text-[color:var(--text-secondary)]">
          Hora <span className="text-[color:var(--text-muted)]">(opcional)</span>
          <input
            id="quick-task-new-time"
            type="time"
            value={time}
            onChange={(event) => { setTime(event.target.value); setAddedConfirmation(""); }}
            disabled={busy}
            className="mt-2 h-12 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-3 text-sm text-[color:var(--text-primary)]"
          />
        </label>
        <label htmlFor="quick-task-new-date" className="text-xs font-medium text-[color:var(--text-secondary)]">
          Día
          <input
            id="quick-task-new-date"
            name="dateKey"
            type="date"
            key={selectedDateKey}
            defaultValue={selectedDateKey}
            disabled={busy}
            className="mt-2 h-12 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-3 text-sm text-[color:var(--text-primary)]"
          />
        </label>
        <button type="submit" disabled={!title.trim() || busy} className="min-h-11 rounded-[var(--radius-pill)] bg-[color:var(--accent)] px-5 text-sm font-semibold text-[color:var(--canvas)] transition-colors hover:bg-[color:var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-45">
          {busy ? "Añadiendo…" : "Añadir"}
        </button>
      </form>
      {addedConfirmation && <p role="status" aria-live="polite" className="mt-3 text-sm text-[color:var(--secondary)]">{addedConfirmation}</p>}

      <div className="mt-4 space-y-3">
        {tasks.length ? tasks.map((task) => <QuickTaskRow key={task.id} task={task} dateKey={selectedDateKey} todayKey={todayKey} onError={setError} onClearError={() => setError("")} />) : (
          <p className="rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] px-5 py-5 text-sm leading-6 text-[color:var(--text-secondary)]">
            Todavía no hay tareas del momento. Añade aquí un primer paso para tenerlo a mano junto a tus rutinas.
          </p>
        )}
      </div>
    </section>
  );
}

function QuickTaskRow({ task, dateKey, todayKey, onError, onClearError }: { task: QuickTask; dateKey: string; todayKey: string; onError: (message: string) => void; onClearError: () => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editTime, setEditTime] = useState(task.reminderTime || "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const titleButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  useEffect(() => {
    if (editing) {
      titleInputRef.current?.focus();
      wasEditing.current = true;
    } else if (!busy && wasEditing.current) {
      titleButtonRef.current?.focus();
      wasEditing.current = false;
    }
  }, [editing, busy]);

  function beginEdit() {
    if (busy) return;
    setEditTitle(task.title);
    setEditTime(task.reminderTime || "");
    setConfirmDelete(false);
    onClearError();
    setEditing(true);
  }

  function cancelEdit() {
    if (busy) return;
    setEditing(false);
    setEditTitle(task.title);
    setEditTime(task.reminderTime || "");
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = editTitle.trim();
    if (!cleanTitle || busy) return;
    setBusy(true);
    onClearError();
    try {
      await updateQuickTask({ taskId: task.id, title: cleanTitle, reminderTime: editTime || null });
      setEditing(false);
      router.refresh();
    } catch {
      onError("No pudimos guardar los cambios. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCompletion() {
    if (busy || dateKey > todayKey) return;
    setBusy(true);
    onClearError();
    try {
      const result = await setQuickTaskCompletion({ taskId: task.id, dateKey, completed: !task.completed });
      if (result.completed && !task.completed) playCompletionSound();
      router.refresh();
    } catch {
      onError("No pudimos actualizar la tarea. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function removeTask() {
    if (busy) return;
    setBusy(true);
    onClearError();
    try {
      await deleteQuickTask({ taskId: task.id });
      router.refresh();
    } catch {
      onError("No pudimos eliminar la tarea. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  function onEditKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit();
    }
  }

  return (
    <article aria-busy={busy} className="min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] p-3 transition-colors hover:border-[color:var(--line-strong)] sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <button
          type="button"
          onClick={toggleCompletion}
          disabled={busy || dateKey > todayKey}
          aria-label={task.completed ? `Marcar ${task.title} como pendiente` : `Completar ${task.title}`}
          aria-pressed={task.completed}
          className={`mt-0.5 grid size-11 shrink-0 place-items-center rounded-full border transition ${task.completed ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] text-transparent hover:border-[color:var(--text-primary)] hover:bg-[color:var(--surface-raised)]"} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <IconCheck className="size-4" />
        </button>

        {editing ? (
          <form onSubmit={saveEdit} onKeyDown={onEditKeyDown} className="grid min-w-0 flex-1 gap-3">
            <label htmlFor={`quick-task-edit-title-${task.id}`} className="min-w-0 text-xs font-medium text-[color:var(--text-secondary)]">
              Título
              <input
                ref={titleInputRef}
                id={`quick-task-edit-title-${task.id}`}
                value={editTitle}
                onChange={(event) => setEditTitle(event.target.value)}
                disabled={busy}
                maxLength={120}
                required
                className="mt-1 h-11 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-3 text-sm text-[color:var(--text-primary)]"
              />
            </label>
            <label htmlFor={`quick-task-edit-time-${task.id}`} className="text-xs font-medium text-[color:var(--text-secondary)]">
              Hora <span className="text-[color:var(--text-muted)]">(opcional)</span>
              <input
                id={`quick-task-edit-time-${task.id}`}
                type="time"
                value={editTime}
                onChange={(event) => setEditTime(event.target.value)}
                disabled={busy}
                className="mt-1 h-11 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-3 text-sm text-[color:var(--text-primary)]"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!editTitle.trim() || busy} className="min-h-11 rounded-[var(--radius-sm)] bg-[color:var(--accent)] px-4 text-sm font-semibold text-[color:var(--canvas)] hover:bg-[color:var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-45">{busy ? "Guardando…" : "Guardar"}</button>
              <button type="button" disabled={busy} onClick={cancelEdit} className="min-h-11 rounded-[var(--radius-sm)] px-4 text-sm text-[color:var(--text-secondary)] hover:bg-[color:var(--surface-raised)] disabled:opacity-50">Cancelar</button>
            </div>
          </form>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0 flex-1">
              <button
                ref={titleButtonRef}
                type="button"
                onClick={beginEdit}
                disabled={busy}
                className={`min-h-11 max-w-full text-left text-base leading-6 disabled:cursor-wait sm:text-[1.05rem] ${task.completed ? "text-[color:var(--text-muted)] line-through" : "text-[color:var(--text-primary)]"}`}
              >
                <span className="break-words [overflow-wrap:anywhere]">{task.title}</span>
              </button>
              <div className="flex flex-wrap items-center gap-2 pb-1">
                {task.reminderTime && <time dateTime={task.reminderTime} className="rounded-full border border-[color:var(--line)] bg-[color:var(--canvas-raised)] px-2.5 py-1 text-xs tabular-nums text-[color:var(--text-secondary)]">{task.reminderTime}</time>}
                {task.carried && <span className="text-xs text-[color:var(--text-muted)]">Pendiente de antes</span>}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-1">
              {confirmDelete ? (
                <>
                  <span className="flex min-h-11 items-center pr-1 text-xs text-[color:var(--text-secondary)]">¿Eliminar esta tarea?</span>
                  <button type="button" disabled={busy} onClick={removeTask} className="min-h-11 rounded-[var(--radius-sm)] px-3 text-sm font-medium text-[color:var(--danger)] hover:bg-[color:var(--surface-raised)] disabled:opacity-50">{busy ? "Eliminando…" : "Sí, eliminar"}</button>
                  <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="min-h-11 rounded-[var(--radius-sm)] px-3 text-sm text-[color:var(--text-secondary)] hover:bg-[color:var(--surface-raised)] disabled:opacity-50">Cancelar</button>
                </>
              ) : (
                <>
                  <button type="button" disabled={busy} onClick={beginEdit} className="min-h-11 rounded-[var(--radius-sm)] px-3 text-sm text-[color:var(--text-secondary)] hover:bg-[color:var(--surface-raised)] disabled:opacity-50">Editar</button>
                  <button type="button" disabled={busy} onClick={() => { onClearError(); setConfirmDelete(true); }} className="min-h-11 rounded-[var(--radius-sm)] px-3 text-sm text-[color:var(--text-muted)] hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--danger)] disabled:opacity-50">Eliminar</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
