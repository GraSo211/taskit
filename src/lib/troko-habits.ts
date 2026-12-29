import type { DashboardTask } from "@/lib/dashboard-types";
import { completionRate, dayStreak, recentDays, routineStreak } from "@/lib/today-logic";

const days = (count: number) => `${count} ${count === 1 ? "día" : "días"}`;

/** How a routine is going, in one line that Troko can read. */
export function habitLine(task: DashboardTask): string {
  if (task.frequency === "WEEKLY") return `- ${task.title}: ${task.completedInSelectedWeek} de ${task.targetCount} esta semana`;
  const week = recentDays(task);
  // Today is not over yet, so it only counts once it is done.
  const due = week.filter((day) => day.state === "done" || day.state === "missed");
  const today = week.at(-1)?.state;
  const rate = completionRate(task);
  return `- ${task.title}: ${[
    // Days without the routine do not break a streak nor add to it.
    `racha de ${days(routineStreak(task))}`,
    due.length ? `${due.filter((day) => day.state === "done").length} de ${due.length} en la última semana` : null,
    rate === null ? null : `${rate}% desde que empezó o en los últimos tres meses`,
    today === "done" ? "hoy ya está" : today === "today" ? "hoy falta" : "hoy no toca",
  ].filter(Boolean).join(", ")}`;
}

export function habitsText(tasks: readonly DashboardTask[], wanted: readonly DashboardTask[], earlierDayStreak: number): string {
  if (!wanted.length) return "No hay rutinas";
  // The general streak only matters when nothing in particular was asked.
  const all = wanted.length === tasks.length;
  return [
    ...(all ? [`Días seguidos con alguna rutina cumplida: ${dayStreak(tasks, earlierDayStreak)}`] : []),
    ...wanted.map(habitLine),
  ].join("\n");
}
