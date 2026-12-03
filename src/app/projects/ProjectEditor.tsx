"use client";

import { useRef, useState, type FormEvent } from "react";
import type { ProjectDetail } from "@/lib/dal";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";

type Props = {
  project?: ProjectDetail;
  onClose: () => void;
  onSave: (values: { title: string; description: string; startDate: string; reminderTime: string; timezone: string }) => Promise<void>;
};

function localDateKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function ProjectEditor({ project, onClose, onSave }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLFormElement>(onClose, titleRef);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await onSave({
        title: String(form.get("title")),
        description: String(form.get("description") || ""),
        startDate: String(form.get("startDate")),
        reminderTime: String(form.get("reminderTime") || ""),
        timezone: project?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    } catch {
      setError("No se pudo guardar el proyecto. Revisa los datos e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vw-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }} data-lenis-prevent>
      <form ref={dialogRef} onKeyDown={onKeyDown} className="vw-dialog project-editor" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="project-editor-title">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="ui-label vw-eyebrow">{project ? "Editar proyecto" : "Nuevo proyecto"}</p>
            <h2 id="project-editor-title" className="display-type mt-2 break-words text-2xl sm:text-3xl">{project ? "Ajusta el rumbo." : "Dale un comienzo."}</h2>
          </div>
          <button type="button" className="ui-button-ghost shrink-0" onClick={onClose} aria-label="Cerrar editor" disabled={busy}>Cerrar</button>
        </div>
        <label className="ui-label mt-6">Nombre<input ref={titleRef} className="ui-field" name="title" required maxLength={120} defaultValue={project?.title} /></label>
        <label className="ui-label mt-5">Descripción <span className="normal-case tracking-normal text-[color:var(--text-muted)]">(opcional)</span><textarea className="ui-field" name="description" rows={3} maxLength={1000} defaultValue={project?.description ?? ""} /></label>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="ui-label">Fecha de inicio<input className="ui-field" name="startDate" type="date" required defaultValue={project?.startDate ?? localDateKey()} /></label>
          <label className="ui-label">Recordatorio <span className="normal-case tracking-normal text-[color:var(--text-muted)]">(opcional)</span><input className="ui-field" name="reminderTime" type="time" defaultValue={project?.reminderTime ?? ""} /></label>
        </div>
        {error && <p className="vw-state-message mt-4" role="alert">{error}</p>}
        <div className="vw-dialog-actions">
          <button type="button" className="ui-button-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="ui-button" disabled={busy}>{busy ? "Guardando…" : "Guardar proyecto"}</button>
        </div>
      </form>
    </div>
  );
}
