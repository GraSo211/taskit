import type { DashboardData, DashboardTask, QuickTask } from "./dashboard-types";
import { addDays } from "./task-time";
import { aggregateProgress, calculateWeeklyProgress } from "./task-logic";

/** How many tasks can be picked as the ones that matter most today. */
export const FOCUS_LIMIT = 3;

type TodayItemBase = {
  key: string;
  id: string;
  title: string;
  note: string | null;
  time: string | null;
  count: number;
  target: number;
  done: boolean;
  focused: boolean;
};

export type TodayItem = TodayItemBase & (
  | { kind: "QUICK"; quickTask: QuickTask }
  | { kind: "DAILY"; task: DashboardTask }
  | { kind: "WEEKLY"; task: DashboardTask }
  | { kind: "EVENT"; dateKey: string }
);

/** Everything that can be ticked off today in one tap; projects are not, so they stay out. */
export function buildToday(data: DashboardData): { day: TodayItem[]; week: TodayItem[]; undated: TodayItem[] } {
  const day: TodayItem[] = [];
  const week: TodayItem[] = [];
  const quickItem = (task: QuickTask): TodayItem => ({
    kind: "QUICK", key: `quick-${task.id}`, id: task.id, title: task.title,
    note: task.carried ? "Pendiente de antes" : null, time: task.reminderTime,
    count: task.completed ? 1 : 0, target: 1, done: task.completed, focused: task.focused ?? false, quickTask: task,
  });

  day.push(...data.quickTasks.map(quickItem));

  for (const task of data.tasks) {
    const weekly = task.frequency === "WEEKLY";
    const count = weekly ? task.completedInSelectedWeek : task.completedCountOnSelectedDate;
    if (!weekly && !task.scheduledOnSelectedDate && count === 0) continue;
    const target = Math.max(1, task.targetCount);
    (weekly ? week : day).push({
      kind: task.frequency, key: `${weekly ? "weekly" : "daily"}-${task.id}`, id: task.id, title: task.title,
      note: task.description, time: task.reminderTime, count, target, done: count >= target, focused: task.focused ?? false, task,
    });
  }

  for (const event of data.events) {
    if (event.mode !== "MANUAL") continue;
    const index = event.days.findIndex((item) => item.dateKey === event.todayKey);
    const today = event.days[index];
    if (!today || (today.status !== "PENDING" && today.status !== "COMPLETED")) continue;
    const done = today.status === "COMPLETED";
    day.push({
      kind: "EVENT", key: `event-${event.id}`, id: event.id, title: event.title,
      note: `Día ${index + 1} de ${event.duration}`, time: null,
      count: done ? 1 : 0, target: 1, done, focused: event.focused ?? false, dateKey: event.todayKey,
    });
  }

  // Array.sort is stable, so untimed items keep their original order at the end.
  day.sort((left, right) => (left.time ?? "99").localeCompare(right.time ?? "99"));
  return { day, week, undated: data.undatedTasks.map(quickItem) };
}

/** Splits an already sorted day by moment. Untimed items close the list. */
export function groupByMoment(items: readonly TodayItem[]): Array<{ label: string; items: TodayItem[] }> {
  const label = (time: string | null) =>
    time === null ? "A cualquier hora" : time < "12:00" ? "Por la mañana" : time < "20:00" ? "Por la tarde" : "Por la noche";
  const groups: Array<{ label: string; items: TodayItem[] }> = [];
  for (const item of items) {
    const current = groups.at(-1);
    if (current?.label === label(item.time)) current.items.push(item);
    else groups.push({ label: label(item.time), items: [item] });
  }
  return groups;
}

/** The first pending item whose hour has not passed yet. */
export function nextUp(day: readonly TodayItem[], clock: string): TodayItem | null {
  return day.find((item) => !item.done && item.time !== null && item.time >= clock) ?? null;
}

/** One tap adds a repetition; once the target is met it takes one back. */
export function nextTapCount(count: number, target: number): number {
  return count >= target ? Math.max(0, count - 1) : count + 1;
}

export type DashboardPatch =
  | { kind: "daily"; taskId: string; dateKey: string; count: number }
  | { kind: "weekly"; taskId: string; count: number }
  | { kind: "quick"; taskId: string; completed: boolean }
  | { kind: "quickAdd"; task: QuickTask }
  | { kind: "quickMove"; taskId: string }
  | { kind: "quickToday"; taskId: string }
  | { kind: "leftovers" }
  | { kind: "focus"; taskId: string; focused: boolean }
  | { kind: "event"; taskId: string; dateKey: string; completed: boolean };

/** Predicts what the server will return, so the screen can change on the tap itself. */
export function applyDashboardPatch(data: DashboardData, patch: DashboardPatch): DashboardData {
  switch (patch.kind) {
    case "quickAdd":
      return patch.task.undated
        ? { ...data, undatedTasks: [...data.undatedTasks, patch.task] }
        : { ...data, quickTasks: [...data.quickTasks, patch.task] };
    case "quickMove":
      return { ...data, quickTasks: data.quickTasks.filter((task) => task.id !== patch.taskId) };
    case "quickToday":
      return planForToday(data, patch.taskId, false);
    case "leftovers":
      return {
        ...data,
        leftovers: [],
        quickTasks: [...data.quickTasks, ...data.leftovers.map((task) => ({ ...task, dateKey: task.todayKey, startDate: task.todayKey, focused: false }))],
      };
    case "focus": {
      const mark = <T extends { id: string; focused?: boolean }>(items: T[]) =>
        items.map((item) => item.id === patch.taskId ? { ...item, focused: patch.focused } : item);
      return planForToday(
        { ...data, quickTasks: mark(data.quickTasks), tasks: mark(data.tasks), events: mark(data.events) },
        patch.taskId,
        patch.focused,
      );
    }
    case "quick": {
      const tick = (task: QuickTask) => task.id === patch.taskId ? { ...task, completed: patch.completed } : task;
      return { ...data, quickTasks: data.quickTasks.map(tick), undatedTasks: data.undatedTasks.map(tick) };
    }
    case "event":
      return {
        ...data,
        events: data.events.map((event) => event.id !== patch.taskId ? event : {
          ...event,
          days: event.days.map((day) => day.dateKey !== patch.dateKey ? day : patch.completed
            ? { ...day, status: "COMPLETED" as const, outcome: "COMPLETED" as const }
            : { ...day, status: "PENDING" as const, outcome: null }),
        }),
      };
    case "daily":
      return withTasks(data, patch.taskId, (task) => patchDaily(task, patch.dateKey, patch.count));
    case "weekly":
      return withTasks(data, patch.taskId, (task) => ({
        ...task,
        completedInSelectedWeek: patch.count,
        progress: { ...task.progress, weekly: calculateWeeklyProgress(patch.count, task.targetCount) },
        history: task.history?.weekly
          ? { ...task.history, weekly: { ...task.history.weekly, completed: patch.count } }
          : task.history,
      }));
  }
}

/** Takes a task out of the list without a day and into today's. */
function planForToday(data: DashboardData, taskId: string, focused: boolean): DashboardData {
  const task = data.undatedTasks.find((item) => item.id === taskId);
  if (!task) return data;
  return {
    ...data,
    undatedTasks: data.undatedTasks.filter((item) => item.id !== taskId),
    quickTasks: [...data.quickTasks, { ...task, undated: false, startDate: task.todayKey, focused }],
  };
}

function patchDaily(task: DashboardTask, dateKey: string, count: number): DashboardTask {
  const completed = count >= task.targetCount;
  const daily = task.history?.daily;
  const next: DashboardTask = {
    ...task,
    completedToday: dateKey === task.todayKey ? completed : task.completedToday,
    history: daily ? {
      ...task.history,
      daily: { ...daily, points: daily.points.map((point) => point.dateKey === dateKey ? { ...point, count, completed } : point) },
    } : task.history,
  };
  if (dateKey !== task.selectedDateKey) return next;
  return {
    ...next,
    completedOnSelectedDate: completed,
    completedCountOnSelectedDate: count,
    progress: { ...task.progress, daily: calculateWeeklyProgress(count, task.targetCount) },
  };
}

function withTasks(data: DashboardData, taskId: string, update: (task: DashboardTask) => DashboardTask): DashboardData {
  const tasks = data.tasks.map((task) => task.id === taskId ? update(task) : task);
  return {
    ...data,
    tasks,
    progress: {
      daily: aggregateProgress(tasks.filter((task) => task.frequency === "DAILY").map((task) => task.progress.daily)),
      weekly: aggregateProgress(tasks.filter((task) => task.frequency === "WEEKLY").map((task) => task.progress.weekly)),
    },
  };
}

export type RecentDay = { dateKey: string; state: "done" | "missed" | "today" | "off" };

/** The last seven days of a daily routine, today included; days before it started are "off". */
export function recentDays(task: DashboardTask): RecentDay[] {
  const points = new Map(task.history?.daily?.points.map((point) => [point.dateKey, point]));
  return Array.from({ length: 7 }, (_, index) => {
    const dateKey = addDays(task.todayKey, index - 6);
    const point = points.get(dateKey);
    const state = point?.completed ? "done"
      : !point?.scheduled ? "off"
        // Today is not over yet, so it never counts as missed.
        : dateKey === task.todayKey ? "today" : "missed";
    return { dateKey, state };
  });
}

/** Daily routines due and done on each of the last seven days. */
export function recentTotals(tasks: readonly DashboardTask[]): Array<{ dateKey: string; done: number; due: number }> {
  const totals = new Map<string, { done: number; due: number }>();
  for (const task of tasks) {
    if (task.frequency !== "DAILY") continue;
    for (const day of recentDays(task)) {
      const total = totals.get(day.dateKey) ?? { done: 0, due: 0 };
      if (day.state !== "off") total.due += 1;
      if (day.state === "done") total.done += 1;
      totals.set(day.dateKey, total);
    }
  }
  return [...totals].sort(([left], [right]) => left.localeCompare(right)).map(([dateKey, total]) => ({ dateKey, ...total }));
}

export type DayMark = { dateKey: string; done: boolean; due: boolean };

/**
 * Days in a row that end today. One without anything planned is skipped, and today only counts once it is done.
 * `earlier` is the streak that was already running before the first of these days: it counts if none of them broke it.
 */
export function countStreak(days: readonly DayMark[], todayKey: string, earlier = 0): number {
  let streak = 0;
  for (const day of [...days].sort((left, right) => right.dateKey.localeCompare(left.dateKey))) {
    if (day.dateKey > todayKey) continue;
    if (day.done) streak += 1;
    else if (day.due && day.dateKey !== todayKey) return streak;
  }
  return streak + earlier;
}

export function routineStreak(task: DashboardTask): number {
  const points = task.history?.daily?.points ?? [];
  return countStreak(points.map((point) => ({ dateKey: point.dateKey, done: point.completed, due: point.scheduled })), task.todayKey, task.history?.daily?.earlierStreak);
}

/** How many of the days it was due got done, in percent. Today only counts once it is done. */
export function completionRate(task: DashboardTask): number | null {
  const due = (task.history?.daily?.points ?? []).filter((point) => point.completed || (point.scheduled && point.dateKey < task.todayKey));
  return due.length ? Math.round((due.filter((point) => point.completed).length / due.length) * 100) : null;
}

/** Days in a row with at least one routine done. */
export function dayStreak(tasks: readonly DashboardTask[], earlier = 0): number {
  const days = new Map<string, DayMark>();
  for (const task of tasks) {
    for (const point of task.history?.daily?.points ?? []) {
      const day = days.get(point.dateKey) ?? { dateKey: point.dateKey, done: false, due: false };
      days.set(point.dateKey, { ...day, done: day.done || point.completed, due: day.due || point.scheduled });
    }
  }
  return tasks[0] ? countStreak([...days.values()], tasks[0].todayKey, earlier) : 0;
}

/** Everything ever completed adds up to a level, and each level asks for ten more than the last. It never goes down. */
export function levelFor(completions: number): { level: number; missing: number } {
  let level = 1;
  let next = 10;
  while (completions >= next) { level += 1; next += level * 10; }
  return { level, missing: next - completions };
}
