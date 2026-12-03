"use client";

import { useRef } from "react";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";

export function ProjectDeleteDialog({ title, error, busy, onClose, onConfirm }: {
  title: string;
  error: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLElement>(onClose, cancelRef);
  return (
    <div className="vw-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} onKeyDown={onKeyDown} className="vw-dialog vw-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-project-title" aria-describedby="delete-project-description" data-lenis-prevent>
        <p className="ui-label vw-eyebrow">Eliminar proyecto</p>
        <h2 id="delete-project-title" className="display-type mt-2 text-2xl">¿Eliminar este proyecto?</h2>
        <p id="delete-project-description" className="mt-2 text-sm leading-6 text-[color:var(--text-secondary)]"><strong className="text-[color:var(--text-primary)]">{title}</strong> y sus tareas dejarán de aparecer en tus proyectos.</p>
        {error && <p className="vw-state-message mt-4" role="alert">{error}</p>}
        <div className="vw-dialog-actions">
          <button ref={cancelRef} type="button" className="ui-button-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="button" className="ui-button vw-danger-action" onClick={onConfirm} disabled={busy}>{busy ? "Eliminando…" : "Eliminar proyecto"}</button>
        </div>
      </section>
    </div>
  );
}
