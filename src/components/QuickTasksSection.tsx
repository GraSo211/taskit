"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { createQuickTask, deleteQuickTask, setQuickTaskCarryOver, updateQuickTask } from "@/app/actions/quick-tasks";
import { IconCheck } from "@/components/icons";
import type { QuickTask } from "@/lib/dashboard-types";


export function QuickTasksSection({ tasks, selectedDateKey, todayKey, carryOver, onToggle }: { tasks: QuickTask[]; selectedDateKey: string; todayKey: string; carryOver: boolean; onToggle: (task: QuickTask) => void }) {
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
    <section aria-labelledby="quick-tasks-heading" className="kb-quick-section ui-card-flat mb-8">
      <header className="kb-quick-header mb-6">
        <p className="ui-label">Sin rutina</p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id="quick-tasks-heading" className="display-type kb-section-title text-[color:var(--text-primary)]">Del momento</h2>
          <span aria-live="polite" className="text-sm tabular-nums text-[color:var(--text-muted)]">{completedCount} de {tasks.length}</span>
        </div>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[color:var(--text-secondary)]">Lo que surge y no forma parte de tu rutina. Tareas para {selectedDateLabel}.</p>
      </header>

      {error && <p role="alert" className="mb-4 rounded-[var(--radius-sm)] border border-[color:var(--danger)]/40 bg-[color:var(--surface)] px-4 py-3 text-sm text-[color:var(--danger)]">{error}</p>}

      <form onSubmit={addTask} className="grid min-w-0 gap-3 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] p-4 sm:grid-cols-[minmax(0,1fr)_9rem_10rem_auto] sm:items-end sm:p-5">
        <label htmlFor="quick-task-new-title" className="kb-form-label min-w-0 text-xs font-medium text-[color:var(--text-secondary)]">
          Tarea
          <input
            id="quick-task-new-title"
            value={title}
            onChange={(event) => { setTitle(event.target.value); setAddedConfirmation(""); }}
            disabled={busy}
            placeholder="¿Qué necesitas hacer?"
            maxLength={120}
            className="ui-field mt-2 w-full min-w-0"
          />
        </label>
        <label htmlFor="quick-task-new-time" className="kb-form-label text-xs font-medium text-[color:var(--text-secondary)]">
          Hora <span className="text-[color:var(--text-muted)]">(opcional)</span>
          <input
            id="quick-task-new-time"
            type="time"
            value={time}
            onChange={(event) => { setTime(event.target.value); setAddedConfirmation(""); }}
            disabled={busy}
            className="ui-field mt-2 w-full min-w-0"
          />
        </label>
        <label htmlFor="quick-task-new-date" className="kb-form-label text-xs font-medium text-[color:var(--text-secondary)]">
          Día
          <input
            id="quick-task-new-date"
            name="dateKey"
            type="date"
            key={selectedDateKey}
            defaultValue={selectedDateKey}
            disabled={busy}
            className="ui-field mt-2 w-full min-w-0"
          />
        </label>
        <button type="submit" disabled={!title.trim() || busy} className="ui-button">
          {busy ? "Añadiendo…" : "Añadir"}
        </button>
      </form>
      {addedConfirmation && <p role="status" aria-live="polite" className="mt-3 text-sm text-[color:var(--secondary)]">{addedConfirmation}</p>}

      <div className="mt-4 space-y-3">
        {tasks.length ? tasks.map((task) => <QuickTaskRow key={task.id} task={task} dateKey={selectedDateKey} todayKey={todayKey} onToggle={onToggle} />) : (
          <p className="kb-empty rounded-[var(--radius-md)] px-5 py-5 text-sm leading-6 text-[color:var(--text-secondary)]">
            Todavía no hay tareas del momento. Añade aquí un primer paso para tenerlo a mano junto a tus rutinas.
          </p>
        )}
      </div>

      <div className="kb-carry-setting ui-card-flat mt-5 flex flex-wrap items-start gap-3 p-4">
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
    </section>
  );
}

/** Edits a quick task in place. Shared by the day list and the daily view. */
export function QuickTaskEditForm({ task, onClose }: { task: QuickTask; onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(task.title);
  const [time, setTime] = useState(task.reminderTime || "");
  const [date, setDate] = useState(task.undated ? "" : task.startDate);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { titleInputRef.current?.focus(); }, []);

  async function run(action: () => Promise<unknown>, failure: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      router.refresh();
      onClose();
    } catch {
      setError(failure);
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    void run(() => updateQuickTask({ taskId: task.id, title: cleanTitle, reminderTime: time || null, ...(date === (task.undated ? "" : task.startDate) ? {} : { dateKey: date || null }) }), "No pudimos guardar los cambios. Inténtalo de nuevo.");
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <form onSubmit={save} onKeyDown={onKeyDown} aria-label={`Editar ${task.title}`} className="grid w-full min-w-0 flex-1 gap-3">
      <label className="min-w-0 text-xs font-medium text-[color:var(--text-secondary)]">
        Título
        <input ref={titleInputRef} value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy} maxLength={120} required className="ui-field mt-1 w-full min-w-0" />
      </label>
      <label className="text-xs font-medium text-[color:var(--text-secondary)]">
        Hora <span className="text-[color:var(--text-muted)]">(opcional)</span>
        <input type="time" value={time} onChange={(event) => setTime(event.target.value)} disabled={busy} className="ui-field mt-1 w-full min-w-0" />
      </label>
      <label className="text-xs font-medium text-[color:var(--text-secondary)]">
        Día <span className="text-[color:var(--text-muted)]">{time ? "(necesario si tiene hora)" : "(vacío = sin fecha)"}</span>
        <input type="date" value={date} min={date === task.startDate ? undefined : task.todayKey} onChange={(event) => setDate(event.target.value)} disabled={busy} required={Boolean(time)} className="ui-field mt-1 w-full min-w-0" />
      </label>
      {error && <p role="alert" className="text-sm text-[color:var(--danger)]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!title.trim() || busy} className="ui-button">{busy ? "Guardando…" : "Guardar"}</button>
        <button type="button" disabled={busy} onClick={onClose} className="ui-button-ghost">Cancelar</button>
        <button
          type="button"
          disabled={busy}
          onClick={() => confirmDelete ? void run(() => deleteQuickTask({ taskId: task.id }), "No pudimos eliminar la tarea. Inténtalo de nuevo.") : setConfirmDelete(true)}
          className="min-h-11 rounded-[var(--radius-sm)] px-3 text-sm text-[color:var(--danger)] hover:bg-[color:var(--surface-raised)] disabled:opacity-50 sm:ml-auto"
        >
          {confirmDelete ? "Sí, eliminar" : "Eliminar"}
        </button>
      </div>
    </form>
  );
}

function QuickTaskRow({ task, dateKey, todayKey, onToggle }: { task: QuickTask; dateKey: string; todayKey: string; onToggle: (task: QuickTask) => void }) {
  const [editing, setEditing] = useState(false);
  const titleButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <article className="ui-card kb-quick-row min-w-0 p-3 sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <button
          type="button"
          onClick={() => onToggle(task)}
          disabled={dateKey > todayKey}
          aria-label={task.completed ? `Marcar ${task.title} como pendiente` : `Completar ${task.title}`}
          aria-pressed={task.completed}
          className={`mt-0.5 grid size-11 shrink-0 place-items-center rounded-full border transition ${task.completed ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] text-transparent hover:border-[color:var(--text-primary)] hover:bg-[color:var(--surface-raised)]"} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <IconCheck className="size-4" />
        </button>

        {editing ? (
          <QuickTaskEditForm task={task} onClose={() => { setEditing(false); requestAnimationFrame(() => titleButtonRef.current?.focus()); }} />
        ) : (
          <div className="min-w-0 flex-1">
            <button
              ref={titleButtonRef}
              type="button"
              title="Editar"
              onClick={() => setEditing(true)}
              className={`min-h-11 w-full text-left text-base leading-6 sm:text-[1.05rem] ${task.completed ? "text-[color:var(--text-muted)] line-through" : "text-[color:var(--text-primary)]"}`}
            >
              <span className="break-words [overflow-wrap:anywhere]">{task.title}</span>
            </button>
            {(task.reminderTime || task.carried) && <div className="flex flex-wrap items-center gap-2 pb-1">
              {task.reminderTime && <time dateTime={task.reminderTime} className="text-xs tabular-nums text-[color:var(--text-secondary)]">{task.reminderTime}</time>}
              {task.carried && <span className="text-xs text-[color:var(--text-muted)]">Pendiente de antes</span>}
            </div>}
          </div>
        )}
      </div>
    </article>
  );
}
