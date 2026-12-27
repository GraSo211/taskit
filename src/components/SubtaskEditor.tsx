"use client";

import { useState, type FormEvent } from "react";

export function SubtaskEditor({ initialTitle = "", label, onCancel, onSave }: { initialTitle?: string; label: string; onCancel: () => void; onSave: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState(initialTitle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = title.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError("");
    try { await onSave(clean); setTitle(""); }
    catch { setError("No pudimos guardarla. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }
  return <form className="tt-form" onSubmit={submit} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onCancel(); } }}>
    <input className="ui-field" autoFocus value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} aria-label={label} placeholder={initialTitle ? undefined : "Escribe y pulsa Enter"} enterKeyHint="done" autoComplete="off" />
    <button type="submit" className="ui-button" disabled={busy || !title.trim()}>Guardar</button>
    <button type="button" className="ui-button-ghost" onClick={onCancel}>{initialTitle ? "Cancelar" : "Listo"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
