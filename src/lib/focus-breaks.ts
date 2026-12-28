import { FOCUS_MAX_MINUTES } from "./personal-types";

export type BreakPlan = {
  minutes: number;
  longMinutes: number;
  /** One long break after this many stretches of focus; 0 for none. */
  longEvery: number;
  /** The break starts by itself when the focus ends. */
  auto: boolean;
};
/** Stretches of focus finished in a row, and when the last one ended. */
export type FocusRounds = { count: number; endedAt: number };

export const BREAK_MINUTES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 45, FOCUS_MAX_MINUTES];
export const LONG_BREAK_EVERY = [2, 3, 4, 5, 6];
export const DEFAULT_BREAKS: BreakPlan = { minutes: 5, longMinutes: 15, longEvery: 4, auto: false };

/** Away for longer than the longest break and a bit more, the count starts over. */
const SAME_RUN_MS = 90 * 60_000;

function parse(raw: string | null): Record<string, unknown> {
  try { return Object(JSON.parse(raw ?? "null")); } catch { return {}; }
}

/** Whatever cannot be read falls back to its default, without losing the rest. */
export function parseBreaks(raw: string | null): BreakPlan {
  const value = parse(raw);
  const pick = (key: "minutes" | "longMinutes" | "longEvery", allowed: number[]) =>
    allowed.includes(value[key] as number) ? value[key] as number : DEFAULT_BREAKS[key];
  return {
    minutes: pick("minutes", BREAK_MINUTES), longMinutes: pick("longMinutes", BREAK_MINUTES),
    longEvery: pick("longEvery", [0, ...LONG_BREAK_EVERY]), auto: value.auto === true,
  };
}

export function parseRounds(raw: string | null): FocusRounds {
  const { count, endedAt } = parse(raw);
  return Number.isInteger(count) && typeof endedAt === "number" ? { count: count as number, endedAt } : { count: 0, endedAt: 0 };
}

export const nextRound = (last: FocusRounds, startedAt: number, endedAt: number): FocusRounds =>
  ({ count: startedAt - last.endedAt > SAME_RUN_MS ? 1 : last.count + 1, endedAt });

export function breakAfter(plan: BreakPlan, round: number): { minutes: number; long: boolean } {
  const long = plan.longEvery > 0 && round > 0 && round % plan.longEvery === 0;
  return { minutes: long ? plan.longMinutes : plan.minutes, long };
}
