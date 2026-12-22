import { prisma } from "@/lib/prisma";
import { selectQuickTasks } from "@/lib/dal";
import { isTaskScheduledOnDate } from "@/lib/task-logic";
import { createQuickTaskSchema } from "@/lib/task-validation";
import { dateKeyToDbDate, dbDateToDateKey, localDateKey, normalizeTimezone, type DateKey } from "@/lib/task-time";

// Task operations for the MCP endpoint. Unlike the server actions, these take
// the user id from the OAuth access token instead of the browser session.

export type TodayTask = {
  id: string;
  kind: "routine" | "quick";
  title: string;
  done: boolean;
  count: number;
  target: number;
  reminderTime: string | null;
  dateKey: DateKey;
  carried: boolean;
};

export async function listTodayTasks(userId: string, now = new Date()): Promise<TodayTask[]> {
  const tasks = await prisma.task.findMany({
    where: {
      userId,
      isActive: true,
      deletedAt: null,
      OR: [{ type: "ROUTINE", frequency: "DAILY" }, { type: "ONE_OFF" }],
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const routines = tasks.flatMap((task) => {
    if (task.type !== "ROUTINE" || task.frequency !== "DAILY") return [];
    const todayKey = localDateKey(now, normalizeTimezone(task.timezone));
    const scheduled = isTaskScheduledOnDate(
      { frequency: "DAILY", targetCount: task.targetCount, scheduledWeekdays: task.scheduledWeekdays, startDate: task.startDate },
      todayKey,
    );
    return scheduled ? [{ task, todayKey }] : [];
  });
  const quickRecords = tasks.filter((task) => task.type === "ONE_OFF");

  const [completions, user] = await Promise.all([
    tasks.length
      ? prisma.taskCompletion.findMany({ where: { taskId: { in: tasks.map((task) => task.id) } } })
      : Promise.resolve([]),
    prisma.user.findUnique({ where: { id: userId }, select: { quickTaskCarryOver: true } }),
  ]);

  const countFor = (taskId: string, dateKey: DateKey) =>
    completions.find((row) => row.taskId === taskId && dbDateToDateKey(row.date) === dateKey)?.count ?? 0;

  const routineItems: TodayTask[] = routines.map(({ task, todayKey }) => {
    const count = countFor(task.id, todayKey);
    const target = Math.max(1, task.targetCount);
    return {
      id: task.id,
      kind: "routine",
      title: task.title,
      done: count >= target,
      count,
      target,
      reminderTime: task.reminderTime,
      dateKey: todayKey,
      carried: false,
    };
  });

  const quickItems: TodayTask[] = selectQuickTasks(quickRecords, completions, {
    date: now,
    carryOver: user?.quickTaskCarryOver ?? false,
  }).map((task) => ({
    id: task.id,
    kind: "quick",
    title: task.title,
    done: task.completed,
    count: task.completed ? 1 : 0,
    target: 1,
    reminderTime: task.reminderTime,
    dateKey: task.dateKey,
    carried: task.carried,
  }));

  const byTime = (left: TodayTask, right: TodayTask) => {
    if (left.reminderTime === right.reminderTime) return 0;
    if (left.reminderTime === null) return 1;
    if (right.reminderTime === null) return -1;
    return left.reminderTime < right.reminderTime ? -1 : 1;
  };
  return [...routineItems, ...quickItems].sort(byTime);
}

export async function setTodayTaskDone(userId: string, taskId: string, done: boolean, now = new Date()) {
  const task = await prisma.task.findFirst({ where: { id: taskId, userId, deletedAt: null, isActive: true } });
  if (!task) throw new Error("Tarea no encontrada");

  const isDailyRoutine = task.type === "ROUTINE" && task.frequency === "DAILY";
  if (!isDailyRoutine && task.type !== "ONE_OFF") {
    throw new Error("Solo se pueden marcar rutinas diarias y tareas rápidas");
  }

  const todayKey = localDateKey(now, normalizeTimezone(task.timezone));
  if (done && todayKey < dbDateToDateKey(task.startDate) && isDailyRoutine) {
    throw new Error("La tarea todavía no empezó");
  }

  const date = dateKeyToDbDate(todayKey);
  if (done) {
    const count = isDailyRoutine ? Math.max(1, task.targetCount) : 1;
    await prisma.taskCompletion.upsert({
      where: { taskId_date: { taskId: task.id, date } },
      create: { taskId: task.id, date, count },
      update: { count },
    });
  } else {
    await prisma.taskCompletion.deleteMany({ where: { taskId: task.id, date } });
  }
  return { id: task.id, title: task.title, done, dateKey: todayKey };
}

export async function completeAllToday(userId: string, now = new Date()) {
  const pending = (await listTodayTasks(userId, now)).filter((task) => !task.done);
  const completed = [];
  for (const task of pending) completed.push(await setTodayTaskDone(userId, task.id, true, now));
  return { completed: completed.length, tasks: completed };
}

/** The user's configured time zone, or else the one of their latest task. */
export async function getUserTimezone(userId: string) {
  const preference = await prisma.notificationPreference.findUnique({ where: { userId }, select: { timezone: true } });
  if (preference) return normalizeTimezone(preference.timezone);
  const lastTask = await prisma.task.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: { timezone: true },
  });
  return normalizeTimezone(lastTask?.timezone ?? "UTC");
}

export async function createQuickTaskFor(
  userId: string,
  input: { title: unknown; reminderTime?: unknown; dateKey?: string },
  now = new Date(),
) {
  const timezone = await getUserTimezone(userId);
  const data = createQuickTaskSchema.parse({
    title: input.title,
    reminderTime: input.reminderTime ?? null,
    dateKey: input.dateKey ?? localDateKey(now, timezone),
    timezone,
  });
  const task = await prisma.task.create({
    data: {
      userId,
      type: "ONE_OFF",
      frequency: null,
      targetCount: 1,
      scheduledWeekdays: [],
      title: data.title,
      description: null,
      reminderTime: data.reminderTime || null,
      timezone: data.timezone,
      startDate: dateKeyToDbDate(data.dateKey),
    },
  });
  return { id: task.id, title: task.title, dateKey: data.dateKey };
}
