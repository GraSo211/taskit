"use client";

import { useRouter } from "next/navigation";
import { startTransition, useOptimistic, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import { createNote, deleteNote, noteToTask, updateNote } from "@/app/actions/notes";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCheck, IconPin, IconTrash } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import { continueList, isList, noteLines, toggleNoteLine } from "@/lib/note-text";
import { NOTE_COLORS, NOTE_COLOR_LABELS, NOTE_MAX_LENGTH, type BoardNote, type NoteColor } from "@/lib/personal-types";
import "./notes.css";

type Draft = Pick<BoardNote, "text" | "color" | "pinned">;
type Patch = { kind: "add"; note: BoardNote } | { kind: "change"; id: string; change: Partial<Draft> } | { kind: "remove"; id: string };
type Filter = "all" | "pinned" | "lists";
const FILTERS: Array<{ value: Filter; label: string }> = [{ value: "all", label: "Todas" }, { value: "pinned", label: "Fijadas" }, { value: "lists", label: "Listas" }];
const TASK_TITLE_LIMIT = 120;

function applyPatch(notes: BoardNote[], patch: Patch): BoardNote[] {
  if (patch.kind === "add") return [patch.note, ...notes];
  if (patch.kind === "remove") return notes.filter((note) => note.id !== patch.id);
  return notes.map((note) => note.id === patch.id ? { ...note, ...patch.change } : note);
}

/** The same note always hangs at the same angle. */
function tilt(id: string) {
  let hash = 0;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) % 997;
  return ((hash % 9) - 4) * 0.45;
}

export function NotesClient({ userName, notes: serverNotes }: { userName: string; notes: BoardNote[] }) {
  const router = useRouter();
  const [notes, patchNotes] = useOptimistic(serverNotes, applyPatch);
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<string | null>(null);
  /** An edit that could not be saved, so its text is still there to try again. */
  const [unsaved, setUnsaved] = useState<(Draft & { id: string }) | null>(null);
  const [alert, setAlert] = useState("");
  const [removed, setRemoved] = useState<Draft | null>(null);
  const [status, setStatus] = useState("");
  const tempId = useRef(0);
  const editorRef = useRef<HTMLDivElement>(null);

  function mutate(patch: Patch, action: () => Promise<unknown>, failure: string): Promise<boolean> {
    setAlert(""); setStatus(""); setRemoved(null);
    return new Promise((resolve) => startTransition(async () => {
      patchNotes(patch);
      try { await action(); resolve(true); } catch { setAlert(failure); resolve(false); }
    }));
  }
  function add(draft: Draft) {
    tempId.current += 1;
    const note = { ...draft, id: `temp-${tempId.current}`, createdAt: new Date().toISOString() };
    return mutate({ kind: "add", note }, () => createNote(draft), "No pudimos guardar la nota. Inténtalo de nuevo.");
  }
  const change = (note: BoardNote, values: Partial<Draft>) =>
    mutate({ kind: "change", id: note.id, change: values }, () => updateNote({ noteId: note.id, ...values }), "No pudimos cambiar la nota. Inténtalo de nuevo.");
  async function saveEdit(note: BoardNote, draft: Draft) {
    setEditing(null); setUnsaved(null);
    if (draft.text === note.text && draft.color === note.color) return true;
    const saved = await change(note, draft);
    if (!saved) { setUnsaved({ ...draft, id: note.id }); setEditing(note.id); }
    return saved;
  }
  /** Going from one note to another keeps what was written in the first. */
  function edit(note: BoardNote) {
    editorRef.current?.querySelector("form")?.requestSubmit();
    setEditing(note.id);
  }
  function closeEditor() { setEditing(null); setUnsaved(null); }
  async function remove(note: BoardNote) {
    setEditing(null);
    if (await mutate({ kind: "remove", id: note.id }, () => deleteNote({ noteId: note.id }), "No pudimos quitar la nota. Inténtalo de nuevo.")) setRemoved(note);
  }
  async function convert(note: BoardNote, text: string) {
    setEditing(null);
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    if (await mutate({ kind: "remove", id: note.id }, async () => {
      if (text !== note.text) await updateNote({ noteId: note.id, text });
      return noteToTask({ noteId: note.id, timezone: timeZone });
    }, "No pudimos convertirla en tarea. Inténtalo de nuevo.")) {
      setStatus("Ahora es una tarea sin fecha. La verás en Hoy.");
    }
  }
  async function logout() { await signOut(); router.push("/inicio"); router.refresh(); }

  const visible = notes.filter((note) => filter === "all" || (filter === "pinned" ? note.pinned : isList(note.text)));
  // Pinned notes go first, and each group keeps the newest on top.
  const ordered = [...visible.filter((note) => note.pinned), ...visible.filter((note) => !note.pinned)];

  return <DashboardShell userName={userName} heading="Notas" description="Tu corcho: ideas, listas y todo lo que no es una tarea." onSignOut={logout}>
    <div className="nt-bar">
      <div className="nt-filter" role="group" aria-label="Qué notas ver">{FILTERS.map(({ value, label }) => <button key={value} type="button"
        aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>
      <div role="status" className="nt-status">
        {status}
        {removed && <>Nota quitada. <button type="button" onClick={() => { const { text, color, pinned } = removed; void add({ text, color, pinned }); }}>Deshacer</button></>}
      </div>
    </div>
    {alert && <p role="alert" className="kb-board-alert">{alert}</p>}

    <div className="nt-board">
      <div className="nt-grid">
        <div className="nt-slot"><NoteForm onSave={add} /></div>
        {ordered.map((note) => <div key={note.id} className="nt-slot" ref={editing === note.id ? editorRef : undefined}>{editing === note.id
          ? <NoteForm note={unsaved?.id === note.id ? { ...note, ...unsaved } : note} onClose={closeEditor} onDelete={() => void remove(note)} onConvert={(text) => void convert(note, text)}
            onSave={(draft) => saveEdit(note, draft)} />
          : <NoteCard note={note} onEdit={() => edit(note)} onPin={() => void change(note, { pinned: !note.pinned })}
            onToggle={(line) => void change(note, { text: toggleNoteLine(note.text, line) })} />}</div>)}
      </div>
      {ordered.length === 0 && filter !== "all" && <p className="nt-none">{filter === "pinned" ? "Todavía no fijaste ninguna nota." : "Empieza una línea con un guion y se vuelve una lista."}</p>}
    </div>
  </DashboardShell>;
}

const paper = (color: NoteColor, id: string) => ({ "--note": `var(--note-${color})`, "--tilt": `${tilt(id)}deg` }) as CSSProperties;

function NoteCard({ note, onEdit, onPin, onToggle }: { note: BoardNote; onEdit: () => void; onPin: () => void; onToggle: (line: number) => void }) {
  const saving = note.id.startsWith("temp-");
  return <article className="nt" data-find={note.id} style={paper(note.color, note.id)} data-pinned={note.pinned} aria-busy={saving}>
    <button type="button" className="nt-pin" disabled={saving} aria-pressed={note.pinned} title={note.pinned ? "Soltar" : "Fijar arriba"}
      aria-label={note.pinned ? "Soltar la nota" : "Fijar la nota arriba"} onClick={onPin}><IconPin className="size-5" /></button>
    <button type="button" className="nt-open" disabled={saving} aria-label="Editar la nota" onClick={onEdit} />
    <div className="nt-text">{noteLines(note.text).map((line, index) => line.kind === "text"
      ? <p key={index}>{line.text || " "}</p>
      : <button key={index} type="button" className="nt-item" disabled={saving} aria-pressed={line.done} onClick={() => onToggle(index)}>
        <span aria-hidden="true">{line.done && <IconCheck className="size-4" />}</span>{line.text}</button>)}</div>
  </article>;
}

function NoteForm({ note, onSave, onClose, onDelete, onConvert }: {
  note?: BoardNote; onSave: (draft: Draft) => Promise<boolean>; onClose?: () => void; onDelete?: () => void; onConvert?: (text: string) => void;
}) {
  const [text, setText] = useState(note?.text ?? "");
  const [color, setColor] = useState<NoteColor>(note?.color ?? "yellow");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const clean = text.trim();

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!clean) return;
    if (note) { await onSave({ text: clean, color, pinned: note.pinned }); return; }
    setText("");
    if (!(await onSave({ text: clean, color, pinned: false }))) setText((current) => current || text);
  }
  function write(next: { text: string; caret: number }) {
    setText(next.text);
    requestAnimationFrame(() => { fieldRef.current?.focus(); fieldRef.current?.setSelectionRange(next.caret, next.caret); });
  }
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape" && onClose) { event.preventDefault(); onClose(); return; }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (event.ctrlKey || event.metaKey) { event.preventDefault(); void save(); return; }
    const next = continueList(text, event.currentTarget.selectionStart);
    if (next) { event.preventDefault(); write(next); }
  }

  return <form className="nt nt-form" style={paper(color, note?.id ?? "")} onSubmit={save}>
    <textarea ref={fieldRef} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKeyDown} maxLength={NOTE_MAX_LENGTH} rows={note ? 4 : 3}
      autoFocus={Boolean(note)} aria-label={note ? "Texto de la nota" : "Nota nueva"} placeholder="Escribe una nota…" />
    <div className="nt-tools">
      <div role="group" aria-label="Color" className="nt-colors">{NOTE_COLORS.map((option) => <button key={option} type="button" title={NOTE_COLOR_LABELS[option]}
        aria-label={NOTE_COLOR_LABELS[option]} aria-pressed={color === option} style={{ "--swatch": `var(--note-${option})` } as CSSProperties} onClick={() => setColor(option)} />)}</div>
      <button type="button" className="nt-plain" onClick={() => { const next = `${text}${text && !text.endsWith("\n") ? "\n" : ""}- `; write({ text: next, caret: next.length }); }}>Lista</button>
    </div>
    <div className="nt-actions">
      <button type="submit" disabled={!clean}>{note ? "Guardar" : "Clavar nota"}</button>
      {onClose && <button type="button" className="nt-plain" onClick={onClose}>Cancelar</button>}
      {onConvert && clean.length <= TASK_TITLE_LIMIT && <button type="button" className="nt-plain" onClick={() => onConvert(clean)}>Pasar a tarea</button>}
      {onDelete && <button type="button" className="nt-plain nt-delete" aria-label="Quitar la nota" title="Quitar" onClick={onDelete}><IconTrash className="size-5" /></button>}
    </div>
  </form>;
}
