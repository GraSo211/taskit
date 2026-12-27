import { useState, type KeyboardEvent } from "react";
import { addDays } from "@/lib/task-time";

/**
 * One tab stop for a whole grid of days, and the arrows to walk through it.
 * Each button carries its day in `data-day` and takes `tabIndex(day)`.
 */
export function useDayGrid(days: readonly string[], home: string, step: { right: number; down: number }) {
  const [visited, setVisited] = useState<string | null>(null);
  const stop = visited !== null && days.includes(visited) ? visited : days.includes(home) ? home : days[days.length - 1];

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const from = (event.target as HTMLElement).dataset.day;
    const move = { ArrowRight: step.right, ArrowLeft: -step.right, ArrowDown: step.down, ArrowUp: -step.down }[event.key];
    if (!from || move === undefined) return;
    event.preventDefault();
    const next = event.currentTarget.querySelector<HTMLElement>(`button[data-day="${addDays(from, move)}"]`);
    if (!next) return;
    setVisited(next.dataset.day!);
    next.focus();
  }

  return { onKeyDown, tabIndex: (day: string) => day === stop ? 0 : -1 };
}
