import { cache } from "react";
import { headers } from "next/headers";

import type { Prisma } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  aggregateProgress,
  calculateProgress,
  calculateWeeklyProgress,
  calculateProjectProgress,
  isTaskScheduledOnDate,
  type TaskFrequency,
} from "@/lib/task-logic";
import { countStreak, type DayMark } from "@/lib/today-logic";
import { projectEvent, type EventDayOutcome, type EventDayStatus } from "@/lib/event-logic";
import { projectSubtaskTree, type SubtaskRow, type SubtaskTreeNode } from "@/lib/subtask-logic";
import {
  addDays,
  dateKeyToDbDate,
  dbDateToDateKey,
  getMondayWeekWindow,
  localDateKey,
  normalizeTimezone,
  isValidDateKey,
  type DateKey,
} from "@/lib/task-time";
import {
  addMonths,
  currentMonthKey,
  dueDateKeyForMonth,
  installmentNumberForMonth,
  isPaymentOverdue,
  isValidMonthKey,
  monthLabel,
  monthsElapsed,
  paymentOccursInMonth,
  sortPaymentItems,
  summarizePayments,
  todayKeyFor,
} from "@/lib/payment-logic";
import { ODS_PAYMENT_CATEGORIES } from "@/lib/payment-seed";
import type {
  PaymentAdminItem,
  PaymentAdminPageData,
  PaymentMonthItem,
  PaymentPendingSummary,
  PaymentsPageData,
} from "@/lib/payment-types";
import { isAllowedApplicationEmail } from "@/lib/allowlist";
import { getRequestUser } from "@/lib/request-user";
import { buildWeek, monthGrid, type WeekDay } from "@/lib/week-logic";
import { summarizeYear, type YearSummary } from "@/lib/year-logic";

export { ALLOWED_APPLICATION_EMAIL, isAllowedApplicationEmail } from "@/lib/allowlist";

// Once per page: several loaders ask for it while the same page is built.
export const getCurrentUser = cache(async () => {
  const requestUser = getRequestUser();
  if (requestUser) return isAllowedApplicationEmail(requestUser.email) ? requestUser : null;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user || !isAllowedApplicationEmail(session.user.email)) return null;

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    image: session.user.image ?? null,
  };
});

export async function requireCurrentUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export type DashboardHistory = {
  daily?: {
    startDate: string;
    endDate: string;
    points: Array<{ dateKey: string; completed: boolean; scheduled: boolean; count: number }>;
    earlierStreak?: number;
  };
  weekly?: {
    weekStart: string;
    weekEnd: string;
    completed: number;
    target: number;
  };
};

export type DashboardProject = {
  id: string;
  title: string;
  description: string | null;
  type: "PROJECT";
  frequency: null;
  startDate: string;
  completed: boolean;
  subtasks: SubtaskTreeNode[];
  progress: ReturnType<typeof calculateProjectProgress>;
};

export type DashboardEvent = {
  id: string;
  title: string;
  description: string | null;
  type: "EVENT";
  mode: "MANUAL" | "AUTOMATIC";
  duration: number;
  failurePolicy: "STOP" | "CONTINUE";
  timezone: string;
  startDate: string;
  todayKey: string;
  days: Array<{
    dateKey: string;
    status: EventDayStatus;
    outcome: EventDayOutcome | null;
  }>;
};

export type DashboardQuickTask = {
  id: string;
  title: string;
  reminderTime: string | null;
  dateKey: string;
  startDate: string;
  completed: boolean;
  carried: boolean;
  todayKey: string;
  undated: boolean;
  focused: boolean;
};

const QUICK_TASK_CARRY_DAYS = 7;

export function selectQuickTasks(
  records: ReadonlyArray<{
    id: string;
    title: string;
    reminderTime: string | null;
    timezone: string;
    startDate: Date;
    createdAt: Date;
    undated?: boolean;
    focusDate?: Date | null;
  }>,
  completions: ReadonlyArray<{ taskId: string; date: Date }>,
  options: { date: Date; selectedDateKey?: string; carryOver: boolean },
): DashboardQuickTask[] {
  const completionKeysByTask = new Map<string, Set<DateKey>>();
  for (const completion of completions) {
    const keys = completionKeysByTask.get(completion.taskId) ?? new Set<DateKey>();
    keys.add(dbDateToDateKey(completion.date));
    completionKeysByTask.set(completion.taskId, keys);
  }

  const selected = options.selectedDateKey;
  return records
    .flatMap((record) => {
      if (record.undated) return [];
      const todayKey = localDateKey(options.date, normalizeTimezone(record.timezone));
      const viewDateKey = selected ?? todayKey;
      const startDateKey = dbDateToDateKey(record.startDate);
      const completionKeys = completionKeysByTask.get(record.id) ?? new Set<DateKey>();
      const carried =
        startDateKey !== viewDateKey &&
        options.carryOver &&
        viewDateKey === todayKey &&
        startDateKey < todayKey &&
        startDateKey >= addDays(todayKey, -(QUICK_TASK_CARRY_DAYS - 1)) &&
        ![...completionKeys].some((key) => key < todayKey);

      if (startDateKey !== viewDateKey && !carried) return [];

      return [{
        task: {
          id: record.id,
          title: record.title,
          reminderTime: record.reminderTime,
          dateKey: viewDateKey,
          startDate: startDateKey,
          completed: completionKeys.has(viewDateKey),
          carried,
          todayKey,
          undated: false,
          focused: isFocused(record, viewDateKey),
        } satisfies DashboardQuickTask,
        createdAt: record.createdAt,
      }];
    })
    .sort((left, right) => {
      const leftTime = left.task.reminderTime;
      const rightTime = right.task.reminderTime;
      if (leftTime !== rightTime) {
        if (leftTime === null) return -1;
        if (rightTime === null) return 1;
        return leftTime < rightTime ? -1 : 1;
      }
      if (left.task.startDate !== right.task.startDate) {
        return left.task.startDate < right.task.startDate ? -1 : 1;
      }
      return left.createdAt.getTime() - right.createdAt.getTime();
    })
    .map(({ task }) => task);
}

/** What was planned for yesterday and never got done, on any day. It is offered once, the day after. */
export function selectLeftovers(
  records: Parameters<typeof selectQuickTasks>[0],
  completions: Parameters<typeof selectQuickTasks>[1],
  date: Date,
): DashboardQuickTask[] {
  const done = new Set(completions.map((row) => row.taskId));
  return records.filter((record) => !done.has(record.id)).flatMap((record) => {
    const yesterday = addDays(localDateKey(date, normalizeTimezone(record.timezone)), -1);
    return selectQuickTasks([record], [], { date, selectedDateKey: yesterday, carryOver: false });
  });
}

/** Tasks waiting without a day. One ticked today stays until tomorrow, so it can be undone. */
export function selectUndatedTasks(
  records: ReadonlyArray<{ id: string; title: string; timezone: string; startDate: Date; undated?: boolean }>,
  completions: ReadonlyArray<{ taskId: string; date: Date }>,
  date: Date,
): DashboardQuickTask[] {
  return records.flatMap((record) => {
    if (!record.undated) return [];
    const todayKey = localDateKey(date, normalizeTimezone(record.timezone));
    const doneKeys = completions.filter((row) => row.taskId === record.id).map((row) => dbDateToDateKey(row.date));
    if (doneKeys.some((key) => key !== todayKey)) return [];
    return [{
      id: record.id,
      title: record.title,
      reminderTime: null,
      dateKey: todayKey,
      startDate: dbDateToDateKey(record.startDate),
      completed: doneKeys.length > 0,
      carried: false,
      todayKey,
      undated: true,
      focused: false,
    }];
  });
}

function isFocused(task: { focusDate?: Date | null }, dateKey: DateKey) {
  return Boolean(task.focusDate) && dbDateToDateKey(task.focusDate!) === dateKey;
}

const DAILY_HISTORY_LENGTH = 84;

function isRoutineRecord<T extends { type: string; frequency: TaskFrequency | null }>(
  task: T,
): task is T & { frequency: TaskFrequency } {
  return task.type !== "PROJECT" && task.frequency !== null;
}

function latestDateKey(...dateKeys: DateKey[]) {
  return dateKeys.reduce((latest, dateKey) => (dateKey > latest ? dateKey : latest));
}

function getTaskHistory(
  task: Parameters<typeof calculateProgress>[0] & { frequency: "DAILY" | "WEEKLY" },
  selectedDateKey: DateKey,
  completionCounts: ReadonlyMap<DateKey, number>,
  weeklyProgress: { completed: number; target: number },
  earlierStreak?: number,
): DashboardHistory {
  if (task.frequency === "DAILY") {
    const startDateKey = task.startDate
      ? typeof task.startDate === "string"
        ? task.startDate
        : dbDateToDateKey(task.startDate)
      : selectedDateKey;
    const startDate = latestDateKey(addDays(selectedDateKey, -(DAILY_HISTORY_LENGTH - 1)), startDateKey);
    const points = [];

    for (let dateKey = startDate; dateKey <= selectedDateKey; dateKey = addDays(dateKey, 1)) {
      const count = completionCounts.get(dateKey) ?? 0;
      points.push({
        dateKey,
        completed: count >= task.targetCount,
        scheduled: isTaskScheduledOnDate(task, dateKey),
        count,
      });
    }

    return { daily: { startDate, endDate: selectedDateKey, points, ...(earlierStreak && { earlierStreak }) } };
  }

  const week = getMondayWeekWindow(selectedDateKey);

  return {
    weekly: {
      weekStart: week.start,
      weekEnd: addDays(week.start, 6),
      completed: weeklyProgress.completed,
      target: weeklyProgress.target,
    },
  };
}

function expandCompletionDates(counts: ReadonlyMap<DateKey, number> | undefined): DateKey[] {
  if (!counts) return [];
  const dates: DateKey[] = [];
  for (const [dateKey, count] of counts) for (let index = 0; index < count; index += 1) dates.push(dateKey);
  return dates;
}

type DailyRecord = Parameters<typeof isTaskScheduledOnDate>[0] & { id: string; targetCount: number };

function dayMarks(task: DailyRecord, counts: ReadonlyMap<DateKey, number>, from: DateKey, to: DateKey): DayMark[] {
  const marks: DayMark[] = [];
  for (let dateKey = from; dateKey <= to; dateKey = addDays(dateKey, 1)) {
    marks.push({ dateKey, done: (counts.get(dateKey) ?? 0) >= task.targetCount, due: isTaskScheduledOnDate(task, dateKey) });
  }
  return marks;
}

/** One mark for each day with any routine: done if any was. */
function mergeMarks(marks: readonly DayMark[]): DayMark[] {
  const days = new Map<DateKey, DayMark>();
  for (const mark of marks) {
    const day = days.get(mark.dateKey);
    days.set(mark.dateKey, { dateKey: mark.dateKey, done: mark.done || Boolean(day?.done), due: mark.due || Boolean(day?.due) });
  }
  return [...days.values()];
}

/**
 * The history that travels to the page covers twelve weeks, and a streak may be older.
 * What came before is read only when nothing in those weeks broke one, which is rare.
 */
async function loadEarlierStreaks(routines: ReadonlyArray<{
  task: DailyRecord; todayKey: DateKey; startDateKey: DateKey; endDateKey: DateKey; counts: ReadonlyMap<DateKey, number>;
}>): Promise<{ byTask: Map<string, number>; days: number }> {
  const recent = routines.map((routine) => {
    const from = addDays(routine.endDateKey, -(DAILY_HISTORY_LENGTH - 1));
    return { ...routine, from, marks: dayMarks(routine.task, routine.counts, latestDateKey(from, routine.startDateKey), routine.endDateKey) };
  });
  const older = recent.filter(({ startDateKey, from }) => startDateKey < from);
  const unbroken = (marks: readonly DayMark[], todayKey: DateKey) => countStreak(marks, todayKey, 1) > countStreak(marks, todayKey);
  const running = older.filter(({ marks, todayKey }) => unbroken(marks, todayKey));
  const daysRunning = older.length > 0 && unbroken(mergeMarks(recent.flatMap(({ marks }) => marks)), older[0].todayKey);
  if (running.length === 0 && !daysRunning) return { byTask: new Map(), days: 0 };

  const rows = await prisma.taskCompletion.findMany({
    where: {
      taskId: { in: (daysRunning ? older : running).map(({ task }) => task.id) },
      date: { lt: dateKeyToDbDate(latestDateKey(...older.map(({ from }) => from))) },
    },
    select: { taskId: true, date: true, count: true },
  });
  const countsByTask = new Map<string, Map<DateKey, number>>();
  for (const row of rows) {
    const counts = countsByTask.get(row.taskId) ?? new Map<DateKey, number>();
    countsByTask.set(row.taskId, counts.set(dbDateToDateKey(row.date), row.count));
  }
  const marksBefore = ({ task, startDateKey, from }: (typeof older)[number]) =>
    dayMarks(task, countsByTask.get(task.id) ?? new Map(), startDateKey, addDays(from, -1));
  return {
    byTask: new Map(running.map((routine) => [routine.task.id, countStreak(marksBefore(routine), routine.from)])),
    days: daysRunning ? countStreak(mergeMarks(older.flatMap(marksBefore)), older[0].from) : 0,
  };
}

/** The oldest active task tells which timezone the user's day runs on. */
async function loadClock(userId: string, date: Date) {
  const oldest = await prisma.task.findFirst({
    where: { userId, isActive: true, deletedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { timezone: true },
  });
  if (!oldest) return null;
  const timezone = normalizeTimezone(oldest.timezone);
  return { timezone, dateKey: localDateKey(date, timezone) };
}

/**
 * Leaves out the quick tasks that no view of that day can show. They pile up
 * for years, and loading them all made every page slower. UTC is at most one
 * day away from any timezone, so both edges get one day of margin.
 */
export function currentTasksFilter(date: Date, selectedDateKey?: DateKey): Prisma.TaskWhereInput {
  const utcToday = localDateKey(date, "UTC");
  const yesterday = addDays(utcToday, -1);
  return {
    OR: [
      { type: { not: "ONE_OFF" } },
      { undated: true, completions: { none: { date: { lt: dateKeyToDbDate(yesterday) } } } },
      {
        undated: false,
        startDate: {
          gte: dateKeyToDbDate(addDays(yesterday, -(QUICK_TASK_CARRY_DAYS - 1))),
          lte: dateKeyToDbDate(addDays(utcToday, 1)),
        },
      },
      ...(selectedDateKey ? [{ undated: false, startDate: dateKeyToDbDate(selectedDateKey) }] : []),
    ],
  };
}

export async function getDashboardData(date = new Date(), requestedSelectedDateKey?: string) {
  const user = await requireCurrentUser();
  const selectedDateKey = isValidDateKey(requestedSelectedDateKey)
    ? requestedSelectedDateKey
    : undefined;
  const paymentMonthKey = currentMonthKey(date);

  const [tasks, clock, userPreferences, paymentItems] = await Promise.all([
    prisma.task.findMany({
      where: {
        userId: user.id,
        isActive: true,
        deletedAt: null,
        ...currentTasksFilter(date, selectedDateKey),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: {
        subtasks: { orderBy: { position: "asc" } },
        eventDayMarks: { orderBy: { date: "asc" } },
      },
    }),
    loadClock(user.id, date),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { quickTaskCarryOver: true },
    }),
    loadPaymentMonthItems(user.id, paymentMonthKey, todayKeyFor(date)),
  ]);

  const routineTasks = tasks.filter(isRoutineRecord);
  const projectTasks = tasks.filter((task) => task.type === "PROJECT");
  const eventTasks = tasks.filter((task) => task.type === "EVENT");
  const eligibleTasks = routineTasks.flatMap((task) => {
    const timezone = normalizeTimezone(task.timezone);
    const todayKey = localDateKey(date, timezone);
    const startDateKey = dbDateToDateKey(task.startDate);
    return startDateKey <= todayKey ? [{ task, timezone, todayKey, startDateKey }] : [];
  });

  const eligibleSelectedDateTasks = eligibleTasks.filter(({ task, startDateKey, todayKey }) => {
    const taskSelectedDateKey = selectedDateKey ?? todayKey;
    if (selectedDateKey === undefined) return startDateKey <= taskSelectedDateKey;
    if (task.frequency === "WEEKLY") {
      const selectedWeekStart = getMondayWeekWindow(taskSelectedDateKey).start;
      return addDays(selectedWeekStart, 7) > startDateKey;
    }
    return startDateKey <= taskSelectedDateKey;
  });
  const dailyTasks = eligibleSelectedDateTasks.filter(({ task }) => task.frequency === "DAILY");
  const dailyCompletionWindows = dailyTasks.map(({ todayKey, startDateKey }) => {
    const taskSelectedDateKey = selectedDateKey ?? todayKey;
    const dailyHistoryStart = latestDateKey(
      addDays(taskSelectedDateKey, -(DAILY_HISTORY_LENGTH - 1)),
      startDateKey,
    );
    return {
      start: dailyHistoryStart,
      end: addDays(taskSelectedDateKey, 1),
    };
  });
  const completionsQuery = dailyCompletionWindows.length
    ? prisma.taskCompletion.findMany({
        where: {
          taskId: { in: dailyTasks.map(({ task }) => task.id) },
          date: {
            gte: dateKeyToDbDate(
              dailyCompletionWindows.reduce(
                (minimum, window) => (window.start < minimum ? window.start : minimum),
                dailyCompletionWindows[0].start,
              ),
            ),
            lt: dateKeyToDbDate(
              dailyCompletionWindows.reduce(
                (maximum, window) => (window.end > maximum ? window.end : maximum),
                dailyCompletionWindows[0].end,
              ),
            ),
          },
        },
        orderBy: { date: "asc" },
      })
    : [];
  const weeklyTasks = eligibleSelectedDateTasks.filter(({ task }) => task.frequency === "WEEKLY");
  const weeklyWindows = weeklyTasks.map(({ todayKey }) => {
    const weekStart = getMondayWeekWindow(selectedDateKey ?? todayKey).start;
    return { start: weekStart, end: addDays(weekStart, 7) };
  });
  const weeklyProgressQuery = weeklyWindows.length
    ? prisma.weeklyTaskProgress.findMany({
        where: {
          taskId: { in: weeklyTasks.map(({ task }) => task.id) },
          weekStart: {
            gte: dateKeyToDbDate(
              weeklyWindows.reduce(
                (minimum, window) => (window.start < minimum ? window.start : minimum),
                weeklyWindows[0].start,
              ),
            ),
            lt: dateKeyToDbDate(
              weeklyWindows.reduce(
                (maximum, window) => (window.end > maximum ? window.end : maximum),
                weeklyWindows[0].end,
              ),
            ),
          },
        },
        orderBy: { weekStart: "asc" },
      })
    : [];

  const quickTaskRecords = tasks.filter((task) => task.type === "ONE_OFF");
  const quickTaskCompletionsQuery = quickTaskRecords.length
    ? prisma.taskCompletion.findMany({
        where: { taskId: { in: quickTaskRecords.map((task) => task.id) } },
      })
    : [];

  const [completions, weeklyProgressRows, quickTaskCompletions] = await Promise.all([
    completionsQuery, weeklyProgressQuery, quickTaskCompletionsQuery,
  ]);
  const completionsByTask = new Map<string, Map<DateKey, number>>();
  for (const completion of completions) {
    const key = dbDateToDateKey(completion.date);
    const counts = completionsByTask.get(completion.taskId) ?? new Map<DateKey, number>();
    counts.set(key, (counts.get(key) ?? 0) + (completion.count ?? 1));
    completionsByTask.set(completion.taskId, counts);
  }
  const earlier = await loadEarlierStreaks(dailyTasks.map(({ task, todayKey, startDateKey }) => ({
    task, todayKey, startDateKey, endDateKey: selectedDateKey ?? todayKey, counts: completionsByTask.get(task.id) ?? new Map<DateKey, number>(),
  })));
  const weeklyProgressByTask = new Map(
    weeklyProgressRows.map((row) => [`${row.taskId}:${dbDateToDateKey(row.weekStart)}`, row.achievedCount]),
  );

  const quickTaskCarryOver = userPreferences?.quickTaskCarryOver ?? false;
  const quickTasks = selectQuickTasks(quickTaskRecords, quickTaskCompletions, {
    date,
    selectedDateKey,
    carryOver: quickTaskCarryOver,
  });
  const undatedTasks = selectUndatedTasks(quickTaskRecords, quickTaskCompletions, date);
  // With carry-over on they are already in today's list.
  const leftovers = quickTaskCarryOver || selectedDateKey ? [] : selectLeftovers(quickTaskRecords, quickTaskCompletions, date);

  const taskData = eligibleSelectedDateTasks.map(({ task, timezone, todayKey }) => {
    const completionCounts = completionsByTask.get(task.id) ?? new Map<DateKey, number>();
    const completionDates = expandCompletionDates(completionCounts);
    const taskSelectedDateKey = selectedDateKey ?? todayKey;
    const selectedWeekStart = getMondayWeekWindow(taskSelectedDateKey).start;
    const completedInSelectedWeek = task.frequency === "WEEKLY"
      ? weeklyProgressByTask.get(`${task.id}:${selectedWeekStart}`) ?? 0
      : 0;
    const progress = task.frequency === "WEEKLY"
      ? {
          ...calculateProgress(task, [], taskSelectedDateKey),
          weekly: calculateWeeklyProgress(completedInSelectedWeek, task.targetCount),
        }
      : calculateProgress(task, completionDates, taskSelectedDateKey);
    const canEditSelectedWeek = task.frequency === "WEEKLY"
      && selectedWeekStart <= getMondayWeekWindow(todayKey).start
      && addDays(selectedWeekStart, 7) > dbDateToDateKey(task.startDate);
    return {
      id: task.id,
      type: "ROUTINE" as const,
      title: task.title,
      description: task.description,
      frequency: task.frequency,
      targetCount: task.targetCount,
      scheduledWeekdays: task.scheduledWeekdays,
      reminderTime: task.reminderTime,
      timezone,
      todayKey,
      startDate: dbDateToDateKey(task.startDate),
      progress,
      history: getTaskHistory(task, taskSelectedDateKey, completionCounts, progress.weekly, earlier.byTask.get(task.id)),
      completedToday: task.frequency === "DAILY" && (completionCounts.get(todayKey) ?? 0) >= task.targetCount,
      selectedDateKey: taskSelectedDateKey,
      completedOnSelectedDate: (completionCounts.get(taskSelectedDateKey) ?? 0) >= task.targetCount,
      completedCountOnSelectedDate: completionCounts.get(taskSelectedDateKey) ?? 0,
      canCompleteSelectedDate: taskSelectedDateKey <= todayKey,
      scheduledOnSelectedDate: isTaskScheduledOnDate(task, taskSelectedDateKey),
      selectedWeekStart,
      completedInSelectedWeek,
      canEditSelectedWeek,
      focused: isFocused(task, taskSelectedDateKey),
    };
  });
  const dashboardTasks = taskData.filter((task) => task.frequency !== "WEEKLY"
    || addDays(task.selectedWeekStart, 7) > task.startDate);
  const projects: DashboardProject[] = projectTasks.flatMap((task) => {
    const timezone = normalizeTimezone(task.timezone);
    const todayKey = localDateKey(date, timezone);
    if (dbDateToDateKey(task.startDate) > todayKey) return [];

    const subtasks = projectSubtaskTree((task.subtasks ?? []) as SubtaskRow[]);
    const progress = calculateProjectProgress(subtasks);
    return [
      {
        id: task.id,
        title: task.title,
        description: task.description,
        type: "PROJECT" as const,
        frequency: null,
        startDate: dbDateToDateKey(task.startDate),
        completed: progress.isComplete,
        subtasks,
        progress,
      },
    ];
  });
  const events: DashboardEvent[] = eventTasks.flatMap((task) => {
    if (!task.eventMode || !task.eventDuration || !task.eventFailurePolicy) return [];
    const timezone = normalizeTimezone(task.timezone);
    const todayKey = localDateKey(date, timezone);
    const projection = projectEvent(
      {
        startDate: dbDateToDateKey(task.startDate),
        duration: task.eventDuration,
        timezone,
        mode: task.eventMode,
        failurePolicy: task.eventFailurePolicy,
      },
      (task.eventDayMarks ?? []).map((mark) => ({ dateKey: mark.date, outcome: mark.outcome })),
      date,
    );
    return [{
      id: task.id,
      title: task.title,
      description: task.description,
      type: "EVENT" as const,
      mode: task.eventMode,
      duration: task.eventDuration,
      failurePolicy: task.eventFailurePolicy,
      timezone,
      startDate: dbDateToDateKey(task.startDate),
      todayKey,
      days: projection.days,
      focused: isFocused(task, todayKey),
    }];
  });

  const paymentSummary = summarizePayments(paymentItems);
  const payments: PaymentPendingSummary = {
    monthKey: paymentMonthKey,
    pendingCount: paymentSummary.totalCount - paymentSummary.paidCount,
    pendingTotal: paymentSummary.pendingTotal,
    totalCount: paymentSummary.totalCount,
  };

  return {
    user,
    clock,
    earlierDayStreak: earlier.days,
    progress: {
      daily: aggregateProgress(
        dashboardTasks
          .filter((task) => task.frequency === "DAILY")
          .map((task) => task.progress.daily),
      ),
      weekly: aggregateProgress(
        taskData
          .filter((task) => task.frequency === "WEEKLY")
          .map((task) => task.progress.weekly),
      ),
    },
    tasks: dashboardTasks,
    quickTasks,
    undatedTasks,
    leftovers,
    quickTaskCarryOver,
    projects,
    events,
    payments,
  };
}

/** Everything planned on the days that `span` picks once it knows today. */
async function loadPlannedDays(date: Date, span: (todayKey: DateKey) => { start: DateKey; length: number }) {
  const user = await requireCurrentUser();
  // Today depends on the timezone, which arrives with the tasks: UTC gives the widest span it can turn out to be.
  const utcToday = localDateKey(date, "UTC");
  const first = span(addDays(utcToday, -1));
  const last = span(addDays(utcToday, 1));
  const [clock, tasks] = await Promise.all([
    loadClock(user.id, date),
    prisma.task.findMany({
      where: {
        userId: user.id, isActive: true, deletedAt: null, undated: false,
        OR: [
          { type: { in: ["ROUTINE", "EVENT"] } },
          {
            type: "ONE_OFF",
            startDate: { gte: dateKeyToDbDate(first.start), lt: dateKeyToDbDate(addDays(last.start, last.length)) },
          },
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: { eventDayMarks: { orderBy: { date: "asc" } } },
    }),
  ]);
  const todayKey = clock?.dateKey ?? utcToday;
  const { start, length } = span(todayKey);
  const quickIds = tasks.filter((task) => task.type === "ONE_OFF").map((task) => task.id);
  const completions = tasks.length
    ? await prisma.taskCompletion.findMany({
        where: {
          taskId: { in: tasks.map((task) => task.id) },
          // A quick task may have been ticked on a later day than its own.
          OR: [
            { date: { gte: dateKeyToDbDate(start), lt: dateKeyToDbDate(addDays(start, length)) } },
            { taskId: { in: quickIds } },
          ],
        },
      })
    : [];
  return { user, todayKey, days: buildWeek({ weekStart: start, length, tasks, completions, now: date }) };
}

export type WeekData = { todayKey: DateKey; days: WeekDay[]; previousDays: WeekDay[] };

/** Everything planned from Monday to Sunday of the week that holds the given day, and of the week before. */
export async function getWeekData(date = new Date(), requestedDateKey?: string): Promise<WeekData> {
  const { todayKey, days } = await loadPlannedDays(date, (today) => ({
    start: addDays(getMondayWeekWindow(isValidDateKey(requestedDateKey) ? requestedDateKey : today).start, -7), length: 14,
  }));
  return { todayKey, days: days.slice(7), previousDays: days.slice(0, 7) };
}

export type MonthData = {
  user: { name: string };
  monthKey: string;
  todayKey: DateKey;
  /** Whole weeks, so the first and last days may belong to the months around. */
  days: WeekDay[];
  payments: Array<{ id: string; title: string; amount: number; dateKey: DateKey; paid: boolean }>;
};

export async function getMonthData(date = new Date(), requestedMonthKey?: string): Promise<MonthData> {
  let monthKey = "";
  const { user, todayKey, days } = await loadPlannedDays(date, (today) => {
    monthKey = isValidMonthKey(requestedMonthKey) ? requestedMonthKey : today.slice(0, 7);
    return monthGrid(monthKey);
  });
  const payments = await loadPaymentMonthItems(user.id, monthKey, todayKey);
  return {
    user: { name: user.name }, monthKey, todayKey, days,
    payments: payments.flatMap(({ id, title, amount, dueDateKey, paid }) => dueDateKey ? [{ id, title, amount, dateKey: dueDateKey, paid }] : []),
  };
}

/** How much was completed on each day of a year, including tasks deleted since. */
export async function getYearData(date = new Date(), requestedYear?: number): Promise<{
  user: { name: string; email: string };
  summary: YearSummary;
}> {
  const user = await requireCurrentUser();
  const oldest = await prisma.task.findFirst({
    where: { userId: user.id }, orderBy: { createdAt: "asc" }, select: { timezone: true },
  });
  const todayKey = localDateKey(date, normalizeTimezone(oldest?.timezone ?? "UTC"));
  const currentYear = Number(todayKey.slice(0, 4));
  const year = requestedYear !== undefined && requestedYear >= 2000 && requestedYear <= currentYear ? requestedYear : currentYear;
  const range = { gte: dateKeyToDbDate(`${year}-01-01`), lt: dateKeyToDbDate(`${year + 1}-01-01`) };
  const [completions, marks] = await Promise.all([
    prisma.taskCompletion.findMany({
      where: { task: { userId: user.id }, date: range },
      select: { date: true, count: true, task: { select: { targetCount: true } } },
    }),
    prisma.eventDayMark.findMany({
      where: { task: { userId: user.id }, date: range, outcome: "COMPLETED" },
      select: { date: true },
    }),
  ]);
  const doneKeys = [
    ...completions.filter((row) => row.count >= row.task.targetCount),
    ...marks,
  ].map((row) => dbDateToDateKey(row.date));
  return { user: { name: user.name, email: user.email }, summary: summarizeYear(year, todayKey, doneKeys) };
}

export type ProjectSummary = {
  id: string;
  title: string;
  description: string | null;
  startDate: string;
  completed: boolean;
  progress: ReturnType<typeof calculateProjectProgress>;
  subtasks: SubtaskTreeNode[];
};

function toProjectSummary(task: {
  id: string;
  title: string;
  description: string | null;
  startDate: Date;
  subtasks?: SubtaskRow[] | null;
}): ProjectSummary {
  const subtasks = projectSubtaskTree((task.subtasks ?? []) as SubtaskRow[]);
  const progress = calculateProjectProgress(subtasks);
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    startDate: dbDateToDateKey(task.startDate),
    completed: progress.isComplete,
    progress,
    subtasks,
  };
}

export async function getProjectsData(): Promise<{
  user: Awaited<ReturnType<typeof requireCurrentUser>>;
  projects: ProjectSummary[];
}> {
  const user = await requireCurrentUser();
  const tasks = await prisma.task.findMany({
    where: { userId: user.id, type: "PROJECT", isActive: true, deletedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { subtasks: { orderBy: { position: "asc" } } },
  });

  return { user, projects: tasks.map(toProjectSummary) };
}

export type ProjectDetail = ProjectSummary & {
  timezone: string;
  reminderTime: string | null;
};

export async function getProjectDetailData(projectId: string): Promise<{
  user: Awaited<ReturnType<typeof requireCurrentUser>>;
  project: ProjectDetail;
} | null> {
  const user = await requireCurrentUser();
  const task = await prisma.task.findFirst({
    where: { id: projectId, userId: user.id, type: "PROJECT", deletedAt: null },
    include: { subtasks: { orderBy: [{ parentId: "asc" }, { position: "asc" }] } },
  });
  if (!task) return null;

  return {
    user,
    project: {
      ...toProjectSummary(task),
      timezone: normalizeTimezone(task.timezone),
      reminderTime: task.reminderTime,
    },
  };
}

export async function getOwnedTask(taskId: string, userId: string) {
  return prisma.task.findFirst({ where: { id: taskId, userId, deletedAt: null } });
}

export async function getOwnedProjectTask(taskId: string, userId: string) {
  return prisma.task.findFirst({
    where: { id: taskId, userId, type: "PROJECT", deletedAt: null },
    include: { subtasks: { orderBy: { position: "asc" } } },
  });
}

export async function getOwnedEvent(taskId: string, userId: string) {
  return prisma.task.findFirst({
    where: { id: taskId, userId, type: "EVENT", deletedAt: null },
    include: { eventDayMarks: { orderBy: { date: "asc" } } },
  });
}

export async function getOwnedTaskIncludingDeleted(taskId: string, userId: string) {
  return prisma.task.findFirst({ where: { id: taskId, userId } });
}

export async function getOwnedSubtask(subtaskId: string, taskId: string, userId: string) {
  return prisma.taskSubtask.findFirst({
    where: { id: subtaskId, taskId, task: { userId, type: "PROJECT", deletedAt: null } },
  });
}

export type HistoryItem = {
  id: string;
  kind: "PROJECT" | "EVENT";
  title: string;
  description: string | null;
  startDate: string;
  deletedAt: string;
};

export async function getHistoryData() {
  const user = await requireCurrentUser();
  const tasks = await prisma.task.findMany({
    where: { userId: user.id, deletedAt: { not: null }, type: { in: ["PROJECT", "EVENT"] } },
    orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
  });
  return {
    user,
    history: tasks.map((task) => ({
      id: task.id,
      kind: task.type as "PROJECT" | "EVENT",
      title: task.title,
      description: task.description,
      startDate: dbDateToDateKey(task.startDate),
      deletedAt: task.deletedAt!.toISOString(),
    })) satisfies HistoryItem[],
  };
}

export async function ensurePaymentCategories(userId: string) {
  await prisma.paymentCategory.createMany({
    data: ODS_PAYMENT_CATEGORIES.map((category) => ({
      userId,
      name: category.name,
      position: category.position,
    })),
    skipDuplicates: true,
  });
}

async function loadPaymentMonthItems(
  userId: string,
  monthKey: string,
  todayKey: string,
): Promise<PaymentMonthItem[]> {
  const payments = await prisma.payment.findMany({
    where: { userId, active: true },
    include: {
      category: true,
      months: { where: { monthKey } },
    },
  });

  return payments
    .filter((payment) => paymentOccursInMonth(payment, monthKey))
    .map((payment) => {
      const month = payment.months[0] ?? null;
      const amount = month?.amount ?? payment.amount;
      const paid = month?.paidAt != null;
      const dueDateKey = dueDateKeyForMonth(monthKey, payment.dueDay);
      return {
        id: payment.id,
        title: payment.title,
        categoryId: payment.categoryId,
        categoryName: payment.category.name,
        kind: payment.kind,
        amount,
        dueDay: payment.dueDay,
        dueDateKey,
        paid,
        paidAt: month?.paidAt ? month.paidAt.toISOString() : null,
        note: month?.note ?? null,
        installmentsTotal: payment.installmentsTotal,
        installmentNumber: installmentNumberForMonth(payment, monthKey),
        overdue: isPaymentOverdue({ paid, dueDateKey }, todayKey),
      } satisfies PaymentMonthItem;
    });
}

export async function getPaymentsPageData(monthKey?: unknown): Promise<PaymentsPageData> {
  const user = await requireCurrentUser();
  await ensurePaymentCategories(user.id);

  const selectedMonth = isValidMonthKey(monthKey) ? monthKey : currentMonthKey();
  const todayKey = todayKeyFor();
  const isCurrentMonth = selectedMonth === currentMonthKey();
  const previousMonthKey = addMonths(selectedMonth, -1);
  const [monthItems, previousItems] = await Promise.all([
    loadPaymentMonthItems(user.id, selectedMonth, todayKey),
    isCurrentMonth ? loadPaymentMonthItems(user.id, previousMonthKey, todayKey) : [],
  ]);
  const items = sortPaymentItems(monthItems);

  return {
    user: { name: user.name, email: user.email },
    month: {
      monthKey: selectedMonth,
      monthLabel: monthLabel(selectedMonth),
      isCurrentMonth,
      todayKey,
      previousMonthKey,
      previousPending: previousItems.filter((item) => !item.paid).length,
      nextMonthKey: addMonths(selectedMonth, 1),
      items,
      summary: summarizePayments(items),
    },
  };
}

export async function getPaymentAdminData(): Promise<PaymentAdminPageData> {
  const user = await requireCurrentUser();
  await ensurePaymentCategories(user.id);

  const [categories, payments] = await Promise.all([
    prisma.paymentCategory.findMany({
      where: { userId: user.id },
      orderBy: [{ position: "asc" }, { name: "asc" }],
    }),
    prisma.payment.findMany({
      where: { userId: user.id },
      include: { category: true },
      orderBy: [{ category: { position: "asc" } }, { title: "asc" }],
    }),
  ]);

  const currentMonth = currentMonthKey();

  return {
    user: { name: user.name, email: user.email },
    categories: categories.map((category) => ({ id: category.id, name: category.name })),
    payments: payments.map((payment) => ({
      id: payment.id,
      title: payment.title,
      note: payment.note,
      categoryId: payment.categoryId,
      categoryName: payment.category.name,
      kind: payment.kind,
      amount: payment.amount,
      dueDay: payment.dueDay,
      startMonth: payment.startMonth,
      installmentsTotal: payment.installmentsTotal,
      active: payment.active,
      remainingInstallments:
        payment.kind === "INSTALLMENTS" && payment.installmentsTotal != null
          ? Math.max(
              0,
              payment.installmentsTotal - Math.max(0, monthsElapsed(payment.startMonth, currentMonth)),
            )
          : null,
    } satisfies PaymentAdminItem)),
  };
}
