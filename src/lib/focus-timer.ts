import { FOCUS_MAX_MINUTES } from "./personal-types";

/** A countdown that survives reloads: while it runs only the end is stored, never the seconds. */
export type FocusTimer = {
  id: string;
  minutes: number;
  taskId: string | null;
  title: string;
  startedAt: string;
  /** Milliseconds since the epoch; null while paused. */
  endsAt: number | null;
  /** What was left when it was paused. */
  leftMs: number;
  /** A break between two stretches: it counts down the same, but it is not time of focus. */
  rest?: true;
};

const MINUTE = 60_000;

export function startTimer(plan: Pick<FocusTimer, "id" | "minutes" | "taskId" | "title" | "rest">, now: number): FocusTimer {
  const leftMs = plan.minutes * MINUTE;
  return { ...plan, startedAt: new Date(now).toISOString(), endsAt: now + leftMs, leftMs };
}

export const timeLeft = (timer: FocusTimer, now: number) =>
  Math.max(0, timer.endsAt === null ? timer.leftMs : timer.endsAt - now);

export const pauseTimer = (timer: FocusTimer, now: number): FocusTimer =>
  timer.endsAt === null ? timer : { ...timer, endsAt: null, leftMs: timeLeft(timer, now) };

export const resumeTimer = (timer: FocusTimer, now: number): FocusTimer =>
  timer.endsAt === null ? { ...timer, endsAt: now + timer.leftMs } : timer;

/** Whole minutes already worked. */
export const minutesSpent = (timer: FocusTimer, now: number) =>
  Math.floor((timer.minutes * MINUTE - timeLeft(timer, now)) / MINUTE);

export function parseTimer(raw: string | null): FocusTimer | null {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<FocusTimer> | null;
    if (!value || typeof value.id !== "string" || typeof value.startedAt !== "string" || typeof value.leftMs !== "number") return null;
    if (!Number.isInteger(value.minutes) || value.minutes! < 1 || value.minutes! > FOCUS_MAX_MINUTES) return null;
    if (value.endsAt !== null && typeof value.endsAt !== "number") return null;
    return {
      id: value.id, minutes: value.minutes!, startedAt: value.startedAt, endsAt: value.endsAt, leftMs: value.leftMs,
      taskId: typeof value.taskId === "string" ? value.taskId : null, title: typeof value.title === "string" ? value.title : "",
      ...(value.rest === true && { rest: true as const }),
    };
  } catch { return null; }
}

export function formatClock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Minutes under the pointer, clockwise from twelve. Crossing twelve stops at the end instead of jumping over. */
export function minutesAtAngle(degrees: number, current: number): number {
  const raw = Math.round((((degrees % 360) + 360) % 360) / 6);
  const minutes = raw === 0 ? (current > 30 ? FOCUS_MAX_MINUTES : 0) : raw;
  if (current >= 45 && minutes <= 15) return FOCUS_MAX_MINUTES;
  if (current <= 15 && minutes >= 45) return 1;
  return Math.max(1, minutes);
}
