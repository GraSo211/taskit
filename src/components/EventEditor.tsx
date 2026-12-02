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
  const titleRef = useRef<HTMLInputElement>(null); const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLFormElement>(onClose, titleRef);
  async function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); setError(""); const form = new FormData(e.currentTarget); try { await onSave({ title: String(form.get("title")), description: String(form.get("description") || ""), startDate: String(form.get("startDate")), duration: Number(form.get("duration")), mode, failurePolicy: policy, timezone: event?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, type: "EVENT" }); } catch { setError("Revisa el título, la fecha y la duración."); } finally { setBusy(false); } }
  return <div className="vw-dialog-backdrop" data-lenis-prevent>
    <form ref={dialogRef} onKeyDown={onKeyDown} className="vw-dialog vw-event-editor" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="event-editor-title">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0"><p className="ui-label text-[color:var(--accent-soft)]">{event ? "Editar evento" : "Nuevo evento"}</p><h2 id="event-editor-title" className="display-type mt-2 break-words text-2xl sm:text-3xl">{event ? "Ajusta el recorrido." : "Dale un comienzo."}</h2></div>
        <button type="button" className="ui-button-ghost shrink-0" onClick={onClose} aria-label="Cerrar editor">Cerrar</button>
      </div>
      <label className="ui-label mt-6">Nombre<input ref={titleRef} className="ui-field" name="title" required defaultValue={event?.title} /></label>
      <label className="ui-label mt-5">Descripción <span className="normal-case tracking-normal text-[color:var(--text-muted)]">(opcional)</span><textarea className="ui-field" name="description" rows={3} defaultValue={event?.description ?? ""} /></label>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="ui-label">Fecha de inicio<input className="ui-field" name="startDate" type="date" required defaultValue={event?.startDate} /></label>
        <label className="ui-label">Duración <span className="normal-case tracking-normal text-[color:var(--text-muted)]">(días)</span><input className="ui-field" name="duration" type="number" min={1} max={366} required defaultValue={event?.duration ?? 7} /></label>
      </div>
      <fieldset className="mt-6 grid gap-2 border-0 p-0 text-sm text-[color:var(--text-secondary)]">
        <legend className="ui-label mb-2">Cómo se registra</legend>
        <label className="vw-option"><input type="radio" name="event-mode" value="MANUAL" checked={mode === "MANUAL"} onChange={() => setMode("MANUAL")} /> <span>Manual<small>Decides cómo termina cada día.</small></span></label>
        <label className="vw-option"><input type="radio" name="event-mode" value="AUTOMATIC" checked={mode === "AUTOMATIC"} onChange={() => setMode("AUTOMATIC")} /> <span>Automático<small>El día se cierra según su fecha local; puedes marcar un fallo o restaurarlo.</small></span></label>
      </fieldset>
      <fieldset className="mt-5 grid gap-2 border-0 border-t border-[color:var(--line)] pt-5 text-sm text-[color:var(--text-secondary)]">
        <legend className="ui-label mb-2">Qué ocurre ante un fallo</legend>
        <label className="vw-option"><input type="radio" name="event-failure-policy" value="CONTINUE" checked={policy === "CONTINUE"} onChange={() => setPolicy("CONTINUE")} /> <span>Continuar<small>Los días siguientes permanecen disponibles.</small></span></label>
        <label className="vw-option"><input type="radio" name="event-failure-policy" value="STOP" checked={policy === "STOP"} onChange={() => setPolicy("STOP")} /> <span>Terminar<small>Los días siguientes quedan bloqueados.</small></span></label>
      </fieldset>
      {error && <p className="vw-state-message mt-4" role="alert">{error}</p>}
      <div className="vw-dialog-actions">
        <button type="button" className="ui-button-ghost" onClick={onClose}>Cancelar</button>
        <button type="submit" className="ui-button" disabled={busy}>{busy ? "Guardando…" : "Guardar evento"}</button>
      </div>
    </form></div>;
}
