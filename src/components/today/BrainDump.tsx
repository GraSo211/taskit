"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { addDays } from "@/lib/task-time";
import { splitLines, type Captured } from "@/lib/quick-capture";
import { deviceClock, describeCapture, readCapture } from "./capture-text";

type Choice = "auto" | "today" | "tomorrow" | "none";
const MAX_LINES = 50;
const MAX_TITLE = 120;

function resolve(line: string, choice: Choice): Captured {
  const read = readCapture(line);
  if (choice === "auto") return read;
  // Without a day the reading is discarded too, so this also undoes a wrong guess.
  if (choice === "none") return { kind: "TASK", title: line, dateKey: null, reminderTime: null };
  const { today } = deviceClock();
  return { kind: "TASK", title: read.title, dateKey: choice === "today" ? today : addDays(today, 1), reminderTime: read.reminderTime };
}

/** Several thoughts at once, one per line, showing where each will go before saving. */
export function BrainDump({ initialText, onSave, onClose }: {
  initialText: string;
  onSave: (items: Captured[]) => Promise<boolean>;
  onClose: (saved: number) => void;
}) {
  const [text, setText] = useState(initialText);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const lines = splitLines(text);
  const items = lines.map((line) => resolve(line, choices[line] ?? "auto"));
  const tooLong = items.some((item) => item.title.length > MAX_TITLE);
  const problem = lines.length > MAX_LINES
    ? `Son ${lines.length} líneas y el máximo es ${MAX_LINES}. Guarda una parte y sigue con el resto.`
    : tooLong ? `Hay una línea de más de ${MAX_TITLE} caracteres. Acórtala para poder guardar.` : "";

  useEffect(() => { textRef.current?.focus(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!items.length || problem || busy) return;
    setBusy(true);
    // Read again now: midnight or the hour of a task may have passed while writing.
    if (await onSave(lines.map((line) => resolve(line, choices[line] ?? "auto")))) onClose(items.length);
    else setBusy(false);
  }

  return <form className="td-dump" onSubmit={submit} onKeyDown={(event) => { if (event.key === "Escape" && !text.trim()) onClose(0); }}>
    <label htmlFor="td-dump-text">Todo lo que tengas en la cabeza</label>
    <p id="td-dump-help">Una cosa por línea. Puedes decir cuándo: «dentista martes 16:00», «gimnasio lunes y jueves 7:00».</p>
    <textarea ref={textRef} id="td-dump-text" aria-describedby="td-dump-help" className="ui-field" rows={5} value={text} disabled={busy} onChange={(event) => setText(event.target.value)} />
    {lines.length > 0 && <ul className="td-list" aria-label="Así se guardará">
      {lines.slice(0, MAX_LINES).map((line, index) => {
        const item = items[index];
        return <li key={`${index}-${line}`} className="td-row td-dump-row">
          <span className="td-title">{item.title}</span>
          <select className="ui-field" aria-label={`Cuándo: ${item.title}`} value={choices[line] ?? "auto"} disabled={busy}
            onChange={(event) => setChoices((current) => ({ ...current, [line]: event.target.value as Choice }))}>
            <option value="auto">{capitalize(describeCapture(readCapture(line)))}</option>
            <option value="today">Pasar a hoy</option>
            <option value="tomorrow">Pasar a mañana</option>
            <option value="none">Texto tal cual, sin fecha</option>
          </select>
        </li>;
      })}
    </ul>}
    {problem && <p role="alert" className="td-problem">{problem}</p>}
    <div className="td-dump-actions">
      <button type="submit" className="ui-button" disabled={!items.length || Boolean(problem) || busy}>
        {busy ? "Guardando…" : items.length > 1 ? `Guardar ${items.length}` : "Guardar"}
      </button>
      <button type="button" className="ui-button-ghost" disabled={busy} onClick={() => onClose(0)}>Cancelar</button>
    </div>
  </form>;
}

function capitalize(text: string) { return text.charAt(0).toUpperCase() + text.slice(1); }
