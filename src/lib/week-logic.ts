import { projectEvent, type EventDayOutcome, type EventFailurePolicy, type EventMode } from "./event-logic";
import { isTaskScheduledOnDate } from "./task-logic";
import { addDays, dbDateToDateKey, getMondayWeekWindow, localDateKey, normalizeTimezone, type DateKey } from "./task-time";

export type WeekItem = {
  key: string;
  id: string;
  kind: "QUICK" | "ROUTINE" | "EVENT";
  title: string;
  time: string | null;
  done: boolean;
  count: number;
  target: number;
  /** Day whose completion ticks this item off; later than its own day when it was carried over. */
  tickKey: DateKey;
  /** Its own day has arrived, so it can be ticked. */
  canTick: boolean;
  /** Only pending quick tasks change day: routines and events have their own calendar. */
  canMove: boolean;
};

export type WeekDay = { dateKey: DateKey; items: WeekItem[] };

type WeekTask = {
  id: string;
  type: string;
  title: string;
  frequency: "DAILY" | "WEEKLY" | null;
  targetCount: number;
  scheduledWeekdays: number[];
  reminderTime: string | null;
  timezone: string;
  startDate: Date;
  eventMode: EventMode | null;
  eventDuration: number | null;
  eventFailurePolicy: EventFailurePolicy | null;
  eventDayMarks: Array<{ date: Date; outcome: EventDayOutcome }>;
};

/** What is planned on each day, from weekStart on. A calendar asks for more than seven days. */
export function buildWeek({ weekStart, length = 7, tasks, completions, now }: {
  weekStart: DateKey;
  length?: number;
  tasks: readonly WeekTask[];
  completions: ReadonlyArray<{ taskId: string; date: Date; count: number }>;
  now: Date;
}): WeekDay[] {
  const days: WeekDay[] = Array.from({ length }, (_, index) => ({ dateKey: addDays(weekStart, index), items: [] }));
  const countsByTask = new Map<string, Map<DateKey, number>>();
  for (const row of completions) {
    const counts = countsByTask.get(row.taskId) ?? new Map<DateKey, number>();
    counts.set(dbDateToDateKey(row.date), row.count);
    countsByTask.set(row.taskId, counts);
  }

  for (const task of tasks) {
    const todayKey = localDateKey(now, normalizeTimezone(task.timezone));
    const startKey = dbDateToDateKey(task.startDate);
    const counts = countsByTask.get(task.id) ?? new Map<DateKey, number>();
    const base = { id: task.id, title: task.title, time: task.reminderTime };

    if (task.type === "ONE_OFF") {
      const doneKey = [...counts.keys()].sort()[0];
      const done = doneKey !== undefined;
      days.find((day) => day.dateKey === startKey)?.items.push({
        ...base, key: `quick-${task.id}`, kind: "QUICK", done, count: done ? 1 : 0, target: 1,
        tickKey: doneKey ?? startKey, canTick: startKey <= todayKey, canMove: !done,
      });
    } else if (task.type === "ROUTINE" && task.frequency === "DAILY") {
      const target = Math.max(1, task.targetCount);
      for (const { dateKey, items } of days) {
        const count = counts.get(dateKey) ?? 0;
        if (count === 0 && !isTaskScheduledOnDate({ ...task, frequency: "DAILY" }, dateKey)) continue;
        items.push({
          ...base, key: `routine-${task.id}-${dateKey}`, kind: "ROUTINE", done: count >= target, count, target,
          tickKey: dateKey, canTick: dateKey <= todayKey, canMove: false,
        });
      }
    } else if (task.type === "EVENT" && task.eventMode && task.eventDuration && task.eventFailurePolicy) {
      const projection = projectEvent(
        {
          startDate: startKey, duration: task.eventDuration, timezone: task.timezone,
          mode: task.eventMode, failurePolicy: task.eventFailurePolicy,
        },
        task.eventDayMarks.map((mark) => ({ dateKey: mark.date, outcome: mark.outcome })),
        todayKey,
      );
      for (const projected of projection.days) {
        // A day blocked by an earlier failure is no longer part of the plan.
        if (projected.status === "BLOCKED") continue;
        const done = projected.status === "COMPLETED";
        days.find((day) => day.dateKey === projected.dateKey)?.items.push({
          ...base, key: `event-${task.id}-${projected.dateKey}`, kind: "EVENT", done, count: done ? 1 : 0, target: 1,
          tickKey: projected.dateKey, canTick: false, canMove: false,
        });
      }
    }
  }

  for (const day of days) day.items.sort(byTime);
  return days;
}

function byTime(left: { time: string | null }, right: { time: string | null }) {
  return (left.time ?? "99").localeCompare(right.time ?? "99");
}

export type WeekPatch =
  | { kind: "tick"; key: string; count: number }
  | { kind: "move"; id: string; dateKey: DateKey | null }
  | { kind: "schedule"; item: WeekItem; dateKey: DateKey };

/** Predicts the board after a tap or a drop, before the server answers. */
export function applyWeekPatch(days: WeekDay[], patch: WeekPatch): WeekDay[] {
  if (patch.kind === "tick") {
    return days.map((day) => ({
      ...day,
      items: day.items.map((item) => item.key !== patch.key ? item : {
        ...item, count: patch.count, done: patch.count >= item.target,
        canMove: item.kind === "QUICK" && patch.count < item.target,
      }),
    }));
  }
  const moved = patch.kind === "schedule"
    ? patch.item
    : days.flatMap((day) => day.items).find((item) => item.kind === "QUICK" && item.id === patch.id);
  if (!moved) return days;
  return days.map((day) => {
    const items = day.items.filter((item) => item.key !== moved.key);
    if (day.dateKey === patch.dateKey) items.push({ ...moved, tickKey: day.dateKey });
    return { ...day, items: items.sort(byTime) };
  });
}

/** The whole weeks, from Monday, that a month (YYYY-MM) touches. */
export function monthGrid(monthKey: string): { start: DateKey; length: number } {
  const first = `${monthKey}-01`;
  const start = getMondayWeekWindow(first).start;
  const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
  let length = 28;
  while (addDays(start, length) <= last) length += 7;
  return { start, length };
}
