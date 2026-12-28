import { useSyncExternalStore } from "react";
import { saveFocusSession } from "@/app/actions/day";
import { playAmbient } from "./ambient";
import { countRound, readBreaks } from "./break-settings";
import { playFocusBell } from "@/lib/completion-sound";
import { breakAfter } from "@/lib/focus-breaks";
import { minutesSpent, parseTimer, pauseTimer, resumeTimer, startTimer, timeLeft, type FocusTimer } from "@/lib/focus-timer";

const TIMER_KEY = "taskit-focus";
const PENDING_KEY = "taskit-focus-pending";
type Session = Parameters<typeof saveFocusSession>[0];

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let timer: FocusTimer | null = null;
/** `round` is the place of a stretch of focus in its run, which decides the break it earns; 0 for a break. */
let finished: { minutes: number; title: string; rest: boolean; round: number } | null = null;
/** Stands in for the storage when the browser refuses it. */
let unsaved: Session[] = [];
let ticking: ReturnType<typeof setInterval> | null = null;

const notify = () => { for (const listener of listeners) listener(); };

function read(): FocusTimer | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(TIMER_KEY); } catch { return timer; }
  if (raw !== cachedRaw) { cachedRaw = raw; timer = parseTimer(raw); }
  return timer;
}

function write(next: FocusTimer | null) {
  timer = next;
  cachedRaw = next && JSON.stringify(next);
  try {
    if (cachedRaw === null) localStorage.removeItem(TIMER_KEY);
    else localStorage.setItem(TIMER_KEY, cachedRaw);
  } catch { /* Without storage it still runs until the page closes. */ }
  notify();
}

/** Sessions wait here until the server has them, so a lost connection loses nothing. */
function pending(change?: (sessions: Session[]) => Session[]): Session[] {
  let stored = unsaved;
  try { stored = [...JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]") as Session[], ...unsaved]; } catch { /* Only what is in memory. */ }
  if (!change) return stored;
  const next = change(stored);
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(next)); unsaved = []; } catch { unsaved = next; }
  return next;
}

async function sendPending() {
  for (const session of pending()) {
    try { await saveFocusSession(session); pending((all) => all.filter(({ id }) => id !== session.id)); }
    catch { /* It stays for the next time, without holding back the others. */ }
  }
}

function record({ id, taskId, title, startedAt, rest }: FocusTimer, minutes: number) {
  if (rest) return;
  pending((all) => [...all, { id, taskId, title, minutes, startedAt, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }]);
  void sendPending();
}

function tick() {
  const current = read();
  if (current && current.endsAt !== null && timeLeft(current, Date.now()) === 0) {
    // Opening the app long after the end is no moment for a bell.
    const late = Date.now() - current.endsAt > 60_000;
    const round = current.rest ? 0 : countRound(Date.parse(current.startedAt), current.endsAt);
    const plan = readBreaks();
    const next = !current.rest && plan.auto && !late ? breakAfter(plan, round) : null;
    record(current, current.minutes);
    if (next) startBreak(next);
    else {
      finished = { minutes: current.minutes, title: current.title, rest: current.rest === true, round };
      write(null);
    }
    playAmbient("none");
    if (!late) announce(current, next?.minutes);
    return;
  }
  notify();
}

function announce({ minutes, title, rest }: FocusTimer, breakMinutes?: number) {
  playFocusBell();
  navigator.vibrate?.([200, 100, 200]);
  if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
  try { new Notification(rest ? "Terminó el descanso" : "Terminó el enfoque", { body: `${minutes} min${title ? `: ${title}` : ""}${breakMinutes ? `. Empieza un descanso de ${breakMinutes} min.` : ""}`, icon: "/icons/icon-192.png" }); }
  catch { /* Android only allows them from the service worker. */ }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!ticking) {
    ticking = setInterval(tick, 500);
    window.addEventListener("storage", notify);
    void sendPending();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size || !ticking) return;
    clearInterval(ticking);
    ticking = null;
    window.removeEventListener("storage", notify);
  };
}

export const isFocusRunning = () => read() !== null;

export function startFocus(plan: { minutes: number; taskId: string | null; title: string }) {
  finished = null;
  write(startTimer({ id: crypto.randomUUID(), ...plan }, Date.now()));
}
export function startBreak({ minutes, long }: { minutes: number; long: boolean }) {
  finished = null;
  write(startTimer({ id: crypto.randomUUID(), minutes, taskId: null, title: long ? "Descanso largo" : "Descanso", rest: true }, Date.now()));
}
export function toggleFocus() {
  const current = read();
  if (current) write((current.endsAt === null ? resumeTimer : pauseTimer)(current, Date.now()));
}
/** Ends early and keeps what was worked, as long as it reached a minute. */
export function stopFocus() {
  const current = read();
  if (!current) return;
  const minutes = minutesSpent(current, Date.now());
  if (minutes >= 1) record(current, minutes);
  write(null);
  playAmbient("none");
}
export function dismissFinished() { finished = null; notify(); }

const none = () => null;
export const useFocusTimer = () => useSyncExternalStore(subscribe, read, none);
export const useFinishedFocus = () => useSyncExternalStore(subscribe, () => finished, none);
/** Seconds left, so whoever shows them renders once per second. */
export const useSecondsLeft = () => useSyncExternalStore(subscribe, () => {
  const current = read();
  return current && Math.ceil(timeLeft(current, Date.now()) / 1000);
}, none);
