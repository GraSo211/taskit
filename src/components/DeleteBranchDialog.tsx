"use client";

import { useRef } from "react";
import { useDialogKeyboard } from "./useDialogKeyboard";

export function DeleteBranchDialog({ title, count, onCancel, onConfirm }: { title: string; count: number; onCancel: () => void; onConfirm: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null); const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLElement>(onCancel, cancelRef);
  return <div className="vw-dialog-backdrop" data-lenis-prevent role="presentation"><section ref={dialogRef} onKeyDown={onKeyDown} className="vw-dialog vw-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-subtask-title" aria-describedby="delete-subtask-description"><h2 id="delete-subtask-title" className="display-type text-2xl">¿Eliminar «{title}»?</h2><p id="delete-subtask-description" className="mt-3 text-sm leading-6 text-[color:var(--text-secondary)]">{count > 0 && (count === 1 ? "También se eliminará su subtarea. " : `También se eliminarán sus ${count} subtareas. `)}Esta acción no se puede deshacer.</p><div className="vw-dialog-actions"><button ref={cancelRef} type="button" className="ui-button-ghost" onClick={onCancel}>Cancelar</button><button type="button" className="ui-button vw-danger-action" onClick={onConfirm}>Eliminar</button></div></section></div>;
}
