import { useSyncExternalStore } from "react";
import { DEFAULT_BREAKS, nextRound, parseBreaks, parseRounds, type BreakPlan } from "@/lib/focus-breaks";

const PLAN_KEY = "taskit-focus-breaks";
const ROUNDS_KEY = "taskit-focus-rounds";

const listeners = new Set<() => void>();
/** Stands in for the storage when the browser refuses it. */
const memory = new Map<string, string>();
let cachedRaw: string | null = null;
let plan = DEFAULT_BREAKS;

function load(key: string) {
  try { return localStorage.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; }
}
function save(key: string, value: object) {
  const raw = JSON.stringify(value);
  try { localStorage.setItem(key, raw); memory.delete(key); } catch { memory.set(key, raw); }
}

export function readBreaks(): BreakPlan {
  const raw = load(PLAN_KEY);
  if (raw !== cachedRaw) { cachedRaw = raw; plan = parseBreaks(raw); }
  return plan;
}
export function changeBreaks(change: Partial<BreakPlan>) {
  save(PLAN_KEY, { ...readBreaks(), ...change });
  for (const listener of listeners) listener();
}

/** Counts a finished stretch and says which one of the run it was. */
export function countRound(startedAt: number, endedAt: number): number {
  const rounds = nextRound(parseRounds(load(ROUNDS_KEY)), startedAt, endedAt);
  save(ROUNDS_KEY, rounds);
  return rounds.count;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}
export const useBreaks = () => useSyncExternalStore(subscribe, readBreaks, () => DEFAULT_BREAKS);
