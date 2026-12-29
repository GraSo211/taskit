import { setEventDayOutcome } from "@/app/actions/events";
import { setQuickTaskCompletion } from "@/app/actions/quick-tasks";
import { setDailyCompletionCount, setWeeklyCompletionCount } from "@/app/actions/tasks";
import type { TodayItem } from "@/lib/today-logic";

/** Stores how many times an item of today's list was done; 0 leaves it pending. */
export async function setItemCount(item: TodayItem, count: number) {
  if (item.kind === "QUICK") {
    await setQuickTaskCompletion({ taskId: item.id, dateKey: item.quickTask.dateKey, completed: count > 0 });
  } else if (item.kind === "DAILY") {
    await setDailyCompletionCount({ taskId: item.id, dateKey: item.task.todayKey, count });
  } else if (item.kind === "WEEKLY") {
    await setWeeklyCompletionCount({ taskId: item.id, weekStart: item.task.selectedWeekStart, count });
  } else {
    await setEventDayOutcome({ taskId: item.id, dateKey: item.dateKey, outcome: count > 0 ? "COMPLETED" : null });
  }
}
