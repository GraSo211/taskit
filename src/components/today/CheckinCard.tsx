"use client";

import { startTransition, useOptimistic, useState } from "react";
import { saveCheckin } from "@/app/actions/day";
import { DAY_LINE_MAX_LENGTH, ENERGY_LABELS, MOOD_LABELS, type DayCheckin } from "@/lib/personal-types";
import { addDays } from "@/lib/task-time";

const mouths = ["M9 17.5q3-3 6 0", "M9 17q3-1.6 6 0", "M9 16.2h6", "M8.5 15.4q3.5 3 7 0", "M8 14.5h8q-.8 4.2-4 4.2T8 14.5Z"];

export function Face({ mood }: { mood: number }) {
  return <svg viewBox="0 0 24 24" className="ck-face" data-mood={mood} aria-hidden="true">
    <circle cx="12" cy="12" r="11" />
    <circle className="ck-ink" cx="8.5" cy="9.8" r="1.3" /><circle className="ck-ink" cx="15.5" cy="9.8" r="1.3" />
    <path d={mouths[mood - 1]} fill={mood === 5 ? "currentColor" : "none"} />
  </svg>;
}

export function CheckinCard({ checkins, dateKey }: { checkins: DayCheckin[]; dateKey: string }) {
  const saved = checkins.find((day) => day.dateKey === dateKey) ?? { dateKey, mood: null, energy: null, line: null };
  const [today, patch] = useOptimistic(saved, (day, change: Partial<DayCheckin>) => ({ ...day, ...change }));
  const [failed, setFailed] = useState(false);
  const [kept, setKept] = useState(false);

  function save(change: { mood?: number | null; energy?: number | null; line?: string }) {
    setFailed(false);
    startTransition(async () => {
      patch(change);
      try { await saveCheckin({ dateKey, ...change }); if (change.line) setKept(true); } catch { setFailed(true); }
    });
  }
  function saveLine(field: HTMLTextAreaElement) {
    const line = field.value.replace(/\s+/g, " ").trim();
    if (line !== (today.line ?? "")) save({ line });
  }

  const previous = Array.from({ length: 6 }, (_, index) => addDays(dateKey, index - 6))
    .map((key) => ({ key, mood: checkins.find((day) => day.dateKey === key)?.mood ?? null }));
  return <section className="bt ck" aria-labelledby="ck-title">
    <header className="bt-head"><h2 id="ck-title">¿Cómo va el día?</h2>{today.mood && <p>{MOOD_LABELS[today.mood - 1]}</p>}</header>
    <div className="ck-moods" role="group" aria-label="Ánimo">{MOOD_LABELS.map((label, index) => <button key={label} type="button" title={label} aria-label={label}
      aria-pressed={today.mood === index + 1} onClick={() => save({ mood: today.mood === index + 1 ? null : index + 1 })}><Face mood={index + 1} /></button>)}</div>
    <div className="ck-energy">
      <span id="ck-energy">Energía</span>
      <div role="group" aria-labelledby="ck-energy">{ENERGY_LABELS.map((label, index) => <button key={label} type="button" title={label} aria-label={label}
        aria-pressed={today.energy === index + 1} data-on={today.energy !== null && index < today.energy}
        onClick={() => save({ energy: today.energy === index + 1 ? null : index + 1 })} />)}</div>
    </div>
    <label className="ck-line">
      <span>Una línea sobre hoy{kept && <em role="status">Guardada</em>}</span>
      <textarea key={dateKey} rows={2} maxLength={DAY_LINE_MAX_LENGTH} defaultValue={saved.line ?? ""} placeholder="Lo que quieras recordar" enterKeyHint="done"
        onChange={() => setKept(false)} onBlur={(event) => saveLine(event.currentTarget)}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur(); } }} />
    </label>
    {previous.some((day) => day.mood) && <ol className="ck-week" aria-label="Ánimo de los últimos días">{previous.map(({ key, mood }) => <li key={key}>
      {mood ? <Face mood={mood} /> : <i />}
      <span aria-hidden="true">{weekday(key, "narrow")}</span><span className="sr-only">{weekday(key, "long")}: {mood ? MOOD_LABELS[mood - 1] : "sin anotar"}</span>
    </li>)}</ol>}
    {failed && <p role="alert" className="hy-alert">No pudimos guardarlo. Inténtalo de nuevo.</p>}
  </section>;
}

const weekday = (dateKey: string, style: "narrow" | "long") =>
  new Intl.DateTimeFormat("es", { weekday: style }).format(new Date(`${dateKey}T12:00:00`));
