import { describe, expect, it } from "vitest";

import type { DashboardData, DashboardEvent, DashboardTask, QuickTask } from "../src/lib/dashboard-types";
import { applyDashboardPatch, buildToday, completionRate, countStreak, dayStreak, groupByMoment, levelFor, nextTapCount, nextUp, recentDays, recentTotals } from "../src/lib/today-logic";

const TODAY = "2026-12-22";
const progress = (completed: number, target: number) => ({
  completed, target, percentage: Math.round((completed / target) * 100), isComplete: completed >= target,
});

function routine(overrides: Partial<DashboardTask> = {}): DashboardTask {
  return {
    id: "r1", type: "ROUTINE", title: "Leer", description: null, frequency: "DAILY", targetCount: 1,
    scheduledWeekdays: [], reminderTime: null, timezone: "UTC", startDate: "2026-12-01", todayKey: TODAY,
    completedToday: false, selectedDateKey: TODAY, completedOnSelectedDate: false, completedCountOnSelectedDate: 0,
    canCompleteSelectedDate: true, scheduledOnSelectedDate: true, selectedWeekStart: "2026-12-21",
    completedInSelectedWeek: 0, canEditSelectedWeek: false,
    progress: { daily: progress(0, 1), weekly: progress(0, 7) },
    history: { daily: { startDate: "2026-12-21", endDate: TODAY, points: [
      { dateKey: "2026-12-21", completed: false, scheduled: true, count: 0 },
      { dateKey: TODAY, completed: false, scheduled: true, count: 0 },
    ] } },
    ...overrides,
  };
}
const quick = (overrides: Partial<QuickTask> = {}): QuickTask => ({
  id: "q1", title: "Comprar pan", reminderTime: null, dateKey: TODAY, startDate: TODAY,
  completed: false, carried: false, todayKey: TODAY, ...overrides,
});
const event = (overrides: Partial<DashboardEvent> = {}): DashboardEvent => ({
  id: "e1", title: "Reto", description: null, type: "EVENT", mode: "MANUAL", duration: 2, failurePolicy: "STOP",
  timezone: "UTC", startDate: "2026-12-21", todayKey: TODAY,
  days: [
    { dateKey: "2026-12-21", status: "COMPLETED", outcome: "COMPLETED" },
    { dateKey: TODAY, status: "PENDING", outcome: null },
  ],
  ...overrides,
});
const data = (overrides: Partial<DashboardData> = {}): DashboardData => ({
  user: { name: "Test", email: "test@example.com" }, clock: null, earlierDayStreak: 0,
  progress: { daily: progress(0, 1), weekly: progress(0, 1) },
  tasks: [], projects: [], events: [], quickTasks: [], undatedTasks: [], leftovers: [], quickTaskCarryOver: false,
  payments: { monthKey: "2026-12", pendingCount: 0, pendingTotal: 0, totalCount: 0 },
  ...overrides,
});

describe("leftovers", () => {
  it("lands in today's list at once", () => {
    const old = quick({ id: "old", startDate: "2026-12-21", dateKey: "2026-12-21" });
    const next = applyDashboardPatch(data({ leftovers: [old], quickTasks: [quick()] }), { kind: "leftovers" });
    expect(next.leftovers).toEqual([]);
    expect(next.quickTasks.map((task) => [task.id, task.dateKey, task.startDate])).toEqual([["q1", TODAY, TODAY], ["old", TODAY, TODAY]]);
  });
});

describe("buildToday", () => {
  it("mixes everything due today, timed items first", () => {
    const { day } = buildToday(data({
      tasks: [routine(), routine({ id: "r2", reminderTime: "09:00" })],
      quickTasks: [quick({ reminderTime: "08:00" })],
      events: [event()],
    }));
    expect(day.map((item) => item.key)).toEqual(["quick-q1", "daily-r2", "daily-r1", "event-e1"]);
  });

  it("hides routines that are not scheduled today unless they already have progress", () => {
    const { day } = buildToday(data({ tasks: [
      routine({ scheduledOnSelectedDate: false }),
      routine({ id: "r2", scheduledOnSelectedDate: false, completedCountOnSelectedDate: 1 }),
    ] }));
    expect(day.map((item) => item.id)).toEqual(["r2"]);
  });

  it("keeps weekly goals apart from the day", () => {
    const today = buildToday(data({ tasks: [routine({ frequency: "WEEKLY", targetCount: 3, completedInSelectedWeek: 1, canEditSelectedWeek: true })] }));
    expect(today.day).toEqual([]);
    expect(today.week[0]).toMatchObject({ kind: "WEEKLY", count: 1, target: 3, done: false });
  });

  it("only lists manual events that can still be marked or are completed today", () => {
    const failed = event({ id: "e3", days: [{ dateKey: TODAY, status: "FAILED", outcome: "FAILED" }] });
    const { day } = buildToday(data({ events: [event(), event({ id: "e2", mode: "AUTOMATIC" }), failed] }));
    expect(day.map((item) => item.id)).toEqual(["e1"]);
  });
});

describe("nextTapCount", () => {
  it("adds one until the target and then undoes one, never wiping the count", () => {
    expect(nextTapCount(0, 1)).toBe(1);
    expect(nextTapCount(1, 1)).toBe(0);
    expect(nextTapCount(2, 5)).toBe(3);
    expect(nextTapCount(5, 5)).toBe(4);
  });
});

describe("applyDashboardPatch", () => {
  it("updates a daily routine, its history and the day's total", () => {
    const next = applyDashboardPatch(data({ tasks: [routine()] }), { kind: "daily", taskId: "r1", dateKey: TODAY, count: 1 });
    expect(next.tasks[0]).toMatchObject({ completedCountOnSelectedDate: 1, completedOnSelectedDate: true, completedToday: true });
    expect(next.tasks[0].history?.daily?.points[1]).toMatchObject({ count: 1, completed: true });
    expect(next.progress.daily.completed).toBe(1);
  });

  it("changes only the history when the patched day is not the selected one", () => {
    const next = applyDashboardPatch(data({ tasks: [routine()] }), { kind: "daily", taskId: "r1", dateKey: "2026-12-21", count: 1 });
    expect(next.tasks[0].completedCountOnSelectedDate).toBe(0);
    expect(next.tasks[0].history?.daily?.points[0].completed).toBe(true);
  });

  it("updates weekly goals and their total", () => {
    const weekly = routine({ frequency: "WEEKLY", targetCount: 2, history: { weekly: { weekStart: "2026-12-21", weekEnd: "2026-12-27", completed: 0, target: 2 } } });
    const next = applyDashboardPatch(data({ tasks: [weekly] }), { kind: "weekly", taskId: "r1", count: 2 });
    expect(next.tasks[0].completedInSelectedWeek).toBe(2);
    expect(next.tasks[0].history?.weekly?.completed).toBe(2);
    expect(next.progress.weekly.isComplete).toBe(true);
  });

  it("adds and toggles quick tasks", () => {
    const added = applyDashboardPatch(data(), { kind: "quickAdd", task: quick() });
    const done = applyDashboardPatch(added, { kind: "quick", taskId: "q1", completed: true });
    expect(done.quickTasks).toHaveLength(1);
    expect(done.quickTasks[0].completed).toBe(true);
  });

  it("marks and clears an event day", () => {
    const done = applyDashboardPatch(data({ events: [event()] }), { kind: "event", taskId: "e1", dateKey: TODAY, completed: true });
    expect(done.events[0].days[1]).toMatchObject({ status: "COMPLETED", outcome: "COMPLETED" });
    const cleared = applyDashboardPatch(done, { kind: "event", taskId: "e1", dateKey: TODAY, completed: false });
    expect(cleared.events[0].days[1]).toMatchObject({ status: "PENDING", outcome: null });
  });
});

describe("moments of the day", () => {
  const { day } = buildToday(data({ quickTasks: [
    quick({ id: "a", reminderTime: "08:00", completed: true }), quick({ id: "b", reminderTime: "11:59" }),
    quick({ id: "c", reminderTime: "12:00" }), quick({ id: "d", reminderTime: "20:00" }), quick({ id: "e" }),
  ] }));

  it("splits the list by hour and leaves untimed items last", () => {
    expect(groupByMoment(day).map((group) => [group.label, group.items.map((item) => item.id)])).toEqual([
      ["Por la mañana", ["a", "b"]], ["Por la tarde", ["c"]], ["Por la noche", ["d"]], ["A cualquier hora", ["e"]],
    ]);
  });

  it("finds the next pending item with an hour", () => {
    expect(nextUp(day, "07:00")?.id).toBe("b");
    expect(nextUp(day, "12:00")?.id).toBe("c");
    expect(nextUp(day, "21:00")).toBeNull();
  });
});

describe("tasks without a day and the three of today", () => {
  const waiting = quick({ id: "u1", undated: true });

  it("keeps undated tasks out of the day", () => {
    const today = buildToday(data({ undatedTasks: [waiting] }));
    expect(today.day).toEqual([]);
    expect(today.undated.map((item) => item.id)).toEqual(["u1"]);
  });

  it("plans an undated task for today when it is moved or picked", () => {
    const moved = applyDashboardPatch(data({ undatedTasks: [waiting] }), { kind: "quickToday", taskId: "u1" });
    expect(moved.undatedTasks).toEqual([]);
    expect(moved.quickTasks[0]).toMatchObject({ id: "u1", undated: false, focused: false });
    const picked = applyDashboardPatch(data({ undatedTasks: [waiting] }), { kind: "focus", taskId: "u1", focused: true });
    expect(buildToday(picked).day[0]).toMatchObject({ id: "u1", focused: true });
  });

  it("marks routines and events as picked, and ticks undated tasks", () => {
    const picked = applyDashboardPatch(data({ tasks: [routine()], events: [event()] }), { kind: "focus", taskId: "e1", focused: true });
    expect(buildToday(picked).day.filter((item) => item.focused).map((item) => item.id)).toEqual(["e1"]);
    const ticked = applyDashboardPatch(data({ undatedTasks: [waiting] }), { kind: "quick", taskId: "u1", completed: true });
    expect(ticked.undatedTasks[0].completed).toBe(true);
  });
});

describe("the last seven days", () => {
  const point = (dateKey: string, completed: boolean, scheduled = true) => ({ dateKey, completed, scheduled, count: completed ? 1 : 0 });
  const task = routine({ history: { daily: { startDate: "2026-12-19", endDate: TODAY, points: [
    point("2026-12-19", true), point("2026-12-20", false, false), point("2026-12-21", false), point(TODAY, false),
  ] } } });

  it("tells done, missed, still open and not due apart", () => {
    expect(recentDays(task).map((day) => day.state)).toEqual(["off", "off", "off", "done", "off", "missed", "today"]);
  });

  it("adds up the daily routines only", () => {
    const totals = recentTotals([task, { ...task, id: "r2" }, routine({ frequency: "WEEKLY" })]);
    expect(totals).toHaveLength(7);
    expect(totals[3]).toEqual({ dateKey: "2026-12-19", done: 2, due: 2 });
    expect(totals[6]).toEqual({ dateKey: TODAY, done: 0, due: 2 });
  });
});

describe("streaks and levels", () => {
  const mark = (dateKey: string, done: boolean, due = true) => ({ dateKey, done, due });

  it("does not break on today or on days off", () => {
    expect(countStreak([mark("2026-12-18", true), mark("2026-12-19", false, false), mark("2026-12-20", true), mark("2026-12-21", true), mark(TODAY, false)], TODAY)).toBe(3);
    expect(countStreak([mark("2026-12-20", true), mark("2026-12-21", false), mark(TODAY, true)], TODAY)).toBe(1);
    expect(countStreak([], TODAY)).toBe(0);
  });

  it("counts a day when any routine was done", () => {
    const task = (id: string, yesterday: boolean, today: boolean) => routine({ id, history: { daily: { startDate: "2026-12-21", endDate: TODAY, points: [
      { dateKey: "2026-12-21", completed: yesterday, scheduled: true, count: yesterday ? 1 : 0 },
      { dateKey: TODAY, completed: today, scheduled: true, count: today ? 1 : 0 },
    ] } } });
    expect(dayStreak([task("a", true, false), task("b", false, true)])).toBe(2);
    expect(dayStreak([])).toBe(0);
  });

  it("asks for ten more on each level", () => {
    expect([0, 9, 10, 29, 30, 60].map(levelFor)).toEqual([
      { level: 1, missing: 10 }, { level: 1, missing: 1 }, { level: 2, missing: 20 }, { level: 2, missing: 1 }, { level: 3, missing: 30 }, { level: 4, missing: 40 },
    ]);
  });
});

describe("completionRate", () => {
  const withDays = (...points: Array<[string, boolean, boolean]>) => routine({ history: { daily: {
    startDate: "2026-12-18", endDate: TODAY,
    points: points.map(([dateKey, scheduled, completed]) => ({ dateKey, scheduled, completed, count: completed ? 1 : 0 })),
  } } });

  it("leaves out the days it was not due, and today until it is done", () => {
    const past: Array<[string, boolean, boolean]> = [["2026-12-19", true, true], ["2026-12-20", false, false], ["2026-12-21", true, false]];
    expect(completionRate(withDays(...past, [TODAY, true, false]))).toBe(50);
    expect(completionRate(withDays(...past, [TODAY, true, true]))).toBe(67);
  });

  it("says nothing before the first due day", () => {
    expect(completionRate(withDays([TODAY, true, false]))).toBeNull();
  });
});
