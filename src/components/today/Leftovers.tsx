import { useState, useSyncExternalStore } from "react";
import type { QuickTask } from "@/lib/dashboard-types";

const DISMISSED_KEY = "taskit-leftovers-dismissed";
const never = () => () => {};
function dismissedDay() {
  try { return localStorage.getItem(DISMISSED_KEY); } catch { return null; }
}

/** What was left undone yesterday, offered once instead of vanishing with the day. */
export function Leftovers({ tasks, onBring }: { tasks: QuickTask[]; onBring: (tasks: QuickTask[]) => Promise<boolean> }) {
  const { todayKey } = tasks[0];
  // The server cannot know if it was dismissed, so it leaves the card out.
  const stored = useSyncExternalStore(never, dismissedDay, () => todayKey);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (stored === todayKey || dismissed === todayKey) return null;

  function dismiss() {
    setDismissed(todayKey);
    try { localStorage.setItem(DISMISSED_KEY, todayKey); } catch { /* It comes back on the next visit. */ }
  }

  return <section className="bt hy-left" aria-labelledby="hy-left">
    <div><h2 id="hy-left">De ayer {tasks.length === 1 ? "quedó 1 tarea" : `quedaron ${tasks.length} tareas`}</h2>
      <p>{tasks.map((task) => task.title).join(", ")}</p></div>
    <div className="hy-left-actions">
      <button type="button" className="ui-button" onClick={() => void onBring(tasks)}>Pasar a hoy</button>
      <button type="button" className="ui-button-ghost" onClick={dismiss}>Dejar así</button>
    </div>
  </section>;
}
