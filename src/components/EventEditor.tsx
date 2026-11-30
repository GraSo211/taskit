"use client";

import { useRef, useState, type FormEvent } from "react";
import type { EventViewModel } from "./EventGrid";
import type { EventFailurePolicy, EventMode } from "@/lib/event-logic";
import { useDialogKeyboard } from "./useDialogKeyboard";

type EventEditorProps = { event?: EventViewModel; onClose: () => void; onSave: (values: Record<string, unknown>) => Promise<void> };
export function EventEditor({ event, onClose, onSave }: EventEditorProps) {
  const [mode, setMode] = useState<EventMode>(event?.mode ?? "MANUAL");
  const [policy, setPolicy] = useState<EventFailurePolicy>(event?.failurePolicy ?? "STOP");
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null); const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLDivElement>(onClose, titleRef);
  async function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); setError(""); const form = new FormData(e.currentTarget); try { await onSave({ title: String(form.get("title")), description: String(form.get("description") || ""), startDate: String(form.get("startDate")), duration: Number(form.get("duration")), mode, failurePolicy: policy, timezone: event?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, type: "EVENT" }); } catch { setError("Revisa el título, la fecha y la duración."); } finally { setBusy(false); } }
  return <div ref={dialogRef} onKeyDown={onKeyDown} data-lenis-prevent className="fixed inset-0 z-50 overflow-y-auto bg-[color:var(--canvas)] px-4 py-6 sm:px-6 sm:py-12" role="dialog" aria-modal="true" aria-labelledby="event-editor-title">
    <form className="mx-auto w-full max-w-2xl rounded-[var(--radius-lg)] border border-[color:var(--line)] bg-[color:var(--surface)] p-5 shadow-[var(--shadow-soft)] sm:p-8" onSubmit={submit}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--secondary)]">{event ? "Editar evento" : "Nuevo evento"}</p><h2 id="event-editor-title" className="display-type mt-3 break-words text-4xl text-[color:var(--text-primary)] sm:text-5xl">{event ? "Ajusta el recorrido." : "Dale un comienzo."}</h2></div>
        <button type="button" className="ghost-link min-h-11 shrink-0 rounded-full px-3 text-sm" onClick={onClose} aria-label="Cerrar editor">Cerrar</button>
      </div>
      <label className="mt-6 block text-sm text-[color:var(--text-secondary)]">Nombre<input ref={titleRef} className="mt-2 min-h-11 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] px-4 py-3 text-base text-[color:var(--text-primary)] outline-none transition-colors focus:border-[color:var(--accent)]" name="title" required defaultValue={event?.title} /></label>
      <label className="mt-5 block text-sm text-[color:var(--text-secondary)]">Descripción <span className="text-[color:var(--text-muted)]">(opcional)</span><textarea className="mt-2 block w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] px-4 py-3 text-base leading-6 text-[color:var(--text-primary)] outline-none transition-colors focus:border-[color:var(--accent)]" name="description" rows={3} defaultValue={event?.description ?? ""} /></label>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm text-[color:var(--text-secondary)]">Fecha de inicio<input className="mt-2 min-h-11 w-full min-w-0 rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] px-3 text-sm text-[color:var(--text-primary)] outline-none transition-colors focus:border-[color:var(--accent)]" name="startDate" type="date" required defaultValue={event?.startDate} /></label>
        <label className="block text-sm text-[color:var(--text-secondary)]">Duración <span className="text-[color:var(--text-muted)]">(días)</span><input className="mt-2 min-h-11 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] px-4 text-base text-[color:var(--text-primary)] outline-none transition-colors focus:border-[color:var(--accent)]" name="duration" type="number" min={1} max={366} required defaultValue={event?.duration ?? 7} /></label>
      </div>
      <fieldset className="mt-6 grid gap-2 border-0 p-0 text-sm text-[color:var(--text-secondary)]">
        <legend className="mb-2 font-medium text-[color:var(--text-primary)]">Cómo se registra</legend>
        <label className="grid min-h-11 grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 rounded-[var(--radius-sm)] p-3 transition-colors hover:bg-[color:var(--canvas-raised)]"><input className="mt-1 accent-[color:var(--accent)]" type="radio" name="event-mode" value="MANUAL" checked={mode === "MANUAL"} onChange={() => setMode("MANUAL")} /> <span>Manual<small className="mt-1 block text-xs leading-5 text-[color:var(--text-muted)]">Decides cómo termina cada día.</small></span></label>
        <label className="grid min-h-11 grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 rounded-[var(--radius-sm)] p-3 transition-colors hover:bg-[color:var(--canvas-raised)]"><input className="mt-1 accent-[color:var(--accent)]" type="radio" name="event-mode" value="AUTOMATIC" checked={mode === "AUTOMATIC"} onChange={() => setMode("AUTOMATIC")} /> <span>Automático<small className="mt-1 block text-xs leading-5 text-[color:var(--text-muted)]">El día se cierra según su fecha local; puedes marcar un fallo o restaurarlo.</small></span></label>
      </fieldset>
      <fieldset className="mt-5 grid gap-2 border-0 border-t border-[color:var(--line)] pt-5 text-sm text-[color:var(--text-secondary)]">
        <legend className="mb-2 font-medium text-[color:var(--text-primary)]">Qué ocurre ante un fallo</legend>
        <label className="grid min-h-11 grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 rounded-[var(--radius-sm)] p-3 transition-colors hover:bg-[color:var(--canvas-raised)]"><input className="mt-1 accent-[color:var(--accent)]" type="radio" name="event-failure-policy" value="CONTINUE" checked={policy === "CONTINUE"} onChange={() => setPolicy("CONTINUE")} /> <span>Continuar<small className="mt-1 block text-xs leading-5 text-[color:var(--text-muted)]">Los días siguientes permanecen disponibles.</small></span></label>
        <label className="grid min-h-11 grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 rounded-[var(--radius-sm)] p-3 transition-colors hover:bg-[color:var(--canvas-raised)]"><input className="mt-1 accent-[color:var(--accent)]" type="radio" name="event-failure-policy" value="STOP" checked={policy === "STOP"} onChange={() => setPolicy("STOP")} /> <span>Terminar<small className="mt-1 block text-xs leading-5 text-[color:var(--text-muted)]">Los días siguientes quedan bloqueados.</small></span></label>
      </fieldset>
      {error && <p className="mt-4 text-sm text-[color:var(--warm)]" role="alert">{error}</p>}
      <div className="-mx-5 sticky bottom-0 mt-6 flex flex-wrap justify-end gap-2 border-t border-[color:var(--line)] bg-[color:var(--surface)] px-5 pb-[env(safe-area-inset-bottom)] pt-4 sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:pb-0">
        <button type="button" className="ghost-link min-h-11 rounded-full px-4 text-sm" onClick={onClose}>Cancelar</button>
        <button type="submit" className="iris-button min-h-12 px-5 text-sm font-semibold" disabled={busy}>{busy ? "Guardando…" : "Guardar evento"}</button>
      </div>
    </form></div>;
}
