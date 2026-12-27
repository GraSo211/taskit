import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findTasks: vi.fn(),
  findOldestTask: vi.fn(),
  findCompletions: vi.fn(),
  findWeeklyProgress: vi.fn(),
  findPayments: vi.fn(),
  findUser: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    task: { findMany: mocks.findTasks, findFirst: mocks.findOldestTask },
    taskCompletion: { findMany: mocks.findCompletions },
    weeklyTaskProgress: { findMany: mocks.findWeeklyProgress },
    payment: { findMany: mocks.findPayments },
    user: { findUnique: mocks.findUser },
  },
}));

const { dayStreak, routineStreak } = await import("../src/lib/today-logic");
const { getDashboardData, getHistoryData } = await import("../src/lib/dal");

const dailyTask = {
  id: "daily-1",
  userId: "user-1",
  title: "Daily",
  description: null,
  frequency: "DAILY" as const,
  targetCount: 1,
  scheduledWeekdays: [1, 3, 5],
  reminderTime: null,
  timezone: "America/Los_Angeles",
  startDate: new Date("2026-05-01T00:00:00.000Z"),
  isActive: true,
  createdAt: new Date("2026-06-01T00:00:00.000Z"),
};

const weeklyTask = {
  id: "weekly-1",
  userId: "user-1",
  title: "Weekly",
  description: null,
  frequency: "WEEKLY" as const,
  targetCount: 2,
  scheduledWeekdays: [],
  reminderTime: null,
  timezone: "UTC",
  startDate: new Date("2026-07-01T00:00:00.000Z"),
  isActive: true,
  createdAt: new Date("2026-07-02T00:00:00.000Z"),
};

describe("getDashboardData history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "santigs211@gmail.com", image: null },
    });
    mocks.findTasks.mockResolvedValue([dailyTask, weeklyTask]);
    mocks.findCompletions.mockResolvedValue([
      { taskId: "daily-1", date: new Date("2026-08-18T00:00:00.000Z") },
      { taskId: "daily-1", date: new Date("2026-08-19T00:00:00.000Z") },
      { taskId: "other-user-task", date: new Date("2026-08-19T00:00:00.000Z") },
    ]);
    mocks.findWeeklyProgress.mockResolvedValue([
      { taskId: "weekly-1", weekStart: new Date("2026-08-17T00:00:00.000Z"), achievedCount: 2 },
    ]);
    mocks.findPayments.mockResolvedValue([]);
    mocks.findOldestTask.mockResolvedValue(null);
    mocks.findUser.mockResolvedValue({ quickTaskCarryOver: false });
  });

  it("returns 84 civil daily points, clamps to startDate, and keeps schedule separate", async () => {
    const data = await getDashboardData(new Date("2026-08-20T01:30:00.000Z"));
    const task = data.tasks.find((item) => item.id === "daily-1");

    expect(task?.history.daily).toMatchObject({
      startDate: "2026-05-28",
      endDate: "2026-08-19",
    });
    expect(task?.history.daily?.points).toHaveLength(84);
    expect(task?.history.daily?.points.at(0)).toEqual({
      dateKey: "2026-05-28",
      completed: false,
      scheduled: false,
      count: 0,
    });
    expect(task?.history.daily?.points.slice(-2)).toEqual([
      { dateKey: "2026-08-18", completed: true, scheduled: false, count: 1 },
      { dateKey: "2026-08-19", completed: true, scheduled: true, count: 1 },
    ]);
  });

  it("clamps daily history and emits the selected Monday-to-Sunday weekly window", async () => {
    mocks.findTasks.mockResolvedValue([
      { ...dailyTask, startDate: new Date("2026-08-18T00:00:00.000Z") },
      weeklyTask,
    ]);

    const data = await getDashboardData(new Date("2026-08-20T01:30:00.000Z"));
    const daily = data.tasks.find((item) => item.id === "daily-1");
    const weekly = data.tasks.find((item) => item.id === "weekly-1");

    expect(daily?.history.daily).toMatchObject({ startDate: "2026-08-18", endDate: "2026-08-19" });
    expect(daily?.history.daily?.points.map(({ dateKey }) => dateKey)).toEqual([
      "2026-08-18",
      "2026-08-19",
    ]);
    expect(weekly?.history.weekly).toEqual({
      weekStart: "2026-08-17",
      weekEnd: "2026-08-23",
      completed: 2,
      target: 2,
    });
    expect(weekly?.history.weekly).not.toHaveProperty("days");
  });

  it("uses one user-scoped completion query covering the required history", async () => {
    await getDashboardData(new Date("2026-08-20T01:30:00.000Z"));

    expect(mocks.findCompletions).toHaveBeenCalledTimes(1);
    expect(mocks.findCompletions).toHaveBeenCalledWith({
      where: {
        taskId: { in: ["daily-1"] },
        date: {
          gte: new Date("2026-05-28T00:00:00.000Z"),
          lt: new Date("2026-08-20T00:00:00.000Z"),
        },
      },
      orderBy: { date: "asc" },
    });
  });

  it("keeps project tasks out of routine aggregates and exposes ordered project data", async () => {
    mocks.findTasks.mockResolvedValue([
      dailyTask,
      weeklyTask,
      {
        id: "project-1",
        userId: "user-1",
        title: "Launch",
        description: null,
        type: "PROJECT",
        frequency: null,
        targetCount: 1,
        scheduledWeekdays: [],
        reminderTime: null,
        timezone: "UTC",
        startDate: new Date("2026-07-01T00:00:00.000Z"),
        isActive: true,
        subtasks: [
          { id: "sub-2", title: "Ship", position: 1, completed: true },
          { id: "sub-1", title: "Draft", position: 0, completed: true },
        ],
      },
    ]);

    const data = await getDashboardData(new Date("2026-08-20T01:30:00.000Z"));

    expect(data.progress.daily).toMatchObject({ completed: 1, target: 1 });
    expect(data.progress.weekly).toMatchObject({ completed: 2, target: 2 });
    expect(data.projects[0]).toMatchObject({ id: "project-1", completed: true });
    expect(data.projects[0].subtasks.map(({ id }) => id)).toEqual(["sub-1", "sub-2"]);
    expect(mocks.findCompletions).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ taskId: { in: ["daily-1"] } }),
    }));
    expect(mocks.findWeeklyProgress).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ taskId: { in: ["weekly-1"] } }),
    }));
  });

  it("projects a selected civil date into daily routine status and editability", async () => {
    const data = await getDashboardData(new Date("2026-08-20T01:30:00.000Z"), "2026-08-21");
    const task = data.tasks.find((item) => item.id === "daily-1");

    expect(task).toMatchObject({
      todayKey: "2026-08-19",
      completedToday: true,
      selectedDateKey: "2026-08-21",
      completedOnSelectedDate: false,
      completedCountOnSelectedDate: 0,
      canCompleteSelectedDate: false,
    });
    expect(data.tasks.some((item) => item.id === "daily-1")).toBe(true);
  });

  it("uses a selected date's week for weekly progress, history, and task visibility", async () => {
    mocks.findCompletions.mockResolvedValue([
      { taskId: "daily-1", date: new Date("2026-07-09T00:00:00.000Z") },
    ]);
    mocks.findWeeklyProgress.mockResolvedValue([
      { taskId: "weekly-1", weekStart: new Date("2026-07-06T00:00:00.000Z"), achievedCount: 10 },
    ]);

    const data = await getDashboardData(new Date("2026-08-20T01:30:00.000Z"), "2026-07-09");
    const daily = data.tasks.find((item) => item.id === "daily-1");
    const weekly = data.tasks.find((item) => item.id === "weekly-1");

    expect(data.progress.weekly).toMatchObject({ completed: 10, target: 2, percentage: 100 });
    expect(weekly).toMatchObject({
      selectedWeekStart: "2026-07-06",
      completedInSelectedWeek: 10,
      canEditSelectedWeek: true,
    });
    expect(weekly?.history.weekly).toEqual({
      weekStart: "2026-07-06",
      weekEnd: "2026-07-12",
      completed: 10,
      target: 2,
    });
    expect(data.tasks.map((task) => task.id)).toEqual(["daily-1", "weekly-1"]);
    expect(daily).toMatchObject({
      scheduledOnSelectedDate: false,
      canCompleteSelectedDate: true,
    });
    expect(mocks.findWeeklyProgress).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        taskId: { in: ["weekly-1"] },
        weekStart: {
          gte: new Date("2026-07-06T00:00:00.000Z"),
          lt: new Date("2026-07-13T00:00:00.000Z"),
        },
      }),
    }));
  });

  it("reads a partial first week and keeps a future selected week read-only", async () => {
    mocks.findTasks.mockResolvedValue([{ ...weeklyTask, startDate: new Date("2026-07-09T00:00:00.000Z") }]);
    mocks.findWeeklyProgress.mockResolvedValue([
      { taskId: "weekly-1", weekStart: new Date("2026-07-06T00:00:00.000Z"), achievedCount: 1 },
    ]);

    const firstWeek = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"), "2026-07-06");
    expect(firstWeek.tasks[0]).toMatchObject({
      selectedWeekStart: "2026-07-06",
      completedInSelectedWeek: 1,
      canEditSelectedWeek: true,
    });

    mocks.findWeeklyProgress.mockResolvedValue([
      { taskId: "weekly-1", weekStart: new Date("2026-08-24T00:00:00.000Z"), achievedCount: 4 },
    ]);
    const futureWeek = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"), "2026-08-27");
    expect(futureWeek.tasks[0]).toMatchObject({
      selectedWeekStart: "2026-08-24",
      completedInSelectedWeek: 4,
      canEditSelectedWeek: false,
    });
  });

  it("ends selected daily history and progress at the selected date", async () => {
    mocks.findCompletions.mockResolvedValue([
      { taskId: "daily-1", date: new Date("2026-08-10T00:00:00.000Z") },
    ]);
    mocks.findWeeklyProgress.mockResolvedValue([]);

    const data = await getDashboardData(new Date("2026-08-20T01:30:00.000Z"), "2026-08-10");
    const daily = data.tasks.find((item) => item.id === "daily-1");

    expect(data.progress.daily).toMatchObject({ completed: 1, target: 1 });
    expect(daily?.progress.daily).toMatchObject({ completed: 1, target: 1 });
    expect(daily?.history.daily).toMatchObject({
      startDate: "2026-05-19",
      endDate: "2026-08-10",
    });
    expect(daily?.history.daily?.points).toHaveLength(84);
    expect(daily?.history.daily?.points.at(-1)).toEqual({
      dateKey: "2026-08-10",
      completed: true,
      scheduled: true,
      count: 1,
    });
    expect(mocks.findCompletions).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        date: {
          gte: new Date("2026-05-19T00:00:00.000Z"),
          lt: new Date("2026-08-11T00:00:00.000Z"),
        },
      }),
    }));
  });

  it("falls back to each task's local today for an invalid selected date", async () => {
    const data = await getDashboardData(new Date("2026-08-20T01:30:00.000Z"), "2026-02-30");
    const task = data.tasks.find((item) => item.id === "daily-1");

    expect(task).toMatchObject({
      selectedDateKey: "2026-08-19",
      completedToday: true,
      completedOnSelectedDate: true,
      completedCountOnSelectedDate: 1,
      canCompleteSelectedDate: true,
    });
  });
});

describe("getDashboardData quick tasks", () => {
  const quickTask = ({
    id,
    startDate,
    reminderTime = null,
  }: {
    id: string;
    startDate: string;
    reminderTime?: string | null;
  }) => ({
    id,
    userId: "user-1",
    type: "ONE_OFF",
    title: id,
    description: null,
    frequency: null,
    targetCount: 1,
    scheduledWeekdays: [],
    reminderTime,
    timezone: "UTC",
    startDate: new Date(`${startDate}T00:00:00.000Z`),
    isActive: true,
    createdAt: new Date("2026-08-01T00:00:00.000Z"),
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "santigs211@gmail.com", image: null },
    });
    mocks.findTasks.mockResolvedValue([]);
    mocks.findCompletions.mockResolvedValue([]);
    mocks.findWeeklyProgress.mockResolvedValue([]);
    mocks.findPayments.mockResolvedValue([]);
    mocks.findOldestTask.mockResolvedValue(null);
    mocks.findUser.mockResolvedValue({ quickTaskCarryOver: false });
  });

  it("shows a one-off only on its own date and keeps it out of routines", async () => {
    mocks.findTasks.mockResolvedValue([
      quickTask({ id: "q-today", startDate: "2026-08-20" }),
      quickTask({ id: "q-later", startDate: "2026-08-25" }),
    ]);

    const today = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"));
    expect(today.quickTasks.map(({ id }) => id)).toEqual(["q-today"]);
    expect(today.quickTasks[0]).toMatchObject({
      dateKey: "2026-08-20",
      todayKey: "2026-08-20",
      completed: false,
      carried: false,
    });
    expect(today.quickTaskCarryOver).toBe(false);
    expect(today.tasks).toEqual([]);

    const later = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"), "2026-08-25");
    expect(later.quickTasks.map(({ id }) => id)).toEqual(["q-later"]);
  });

  it("sorts untimed tasks first and timed tasks ascending", async () => {
    mocks.findTasks.mockResolvedValue([
      quickTask({ id: "q-late", startDate: "2026-08-20", reminderTime: "09:00" }),
      quickTask({ id: "q-none", startDate: "2026-08-20" }),
      quickTask({ id: "q-early", startDate: "2026-08-20", reminderTime: "07:30" }),
    ]);

    const data = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"));
    expect(data.quickTasks.map(({ id }) => id)).toEqual(["q-none", "q-early", "q-late"]);
  });

  it("hides yesterday's pending one-off while carry-over is off", async () => {
    mocks.findTasks.mockResolvedValue([quickTask({ id: "q-yesterday", startDate: "2026-08-19" })]);

    const data = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"));
    expect(data.quickTasks).toEqual([]);
    expect(data.leftovers).toMatchObject([{ id: "q-yesterday", startDate: "2026-08-19", todayKey: "2026-08-20" }]);
  });

  it("offers only what yesterday left undone", async () => {
    mocks.findTasks.mockResolvedValue([
      quickTask({ id: "q-older", startDate: "2026-08-18" }),
      quickTask({ id: "q-done", startDate: "2026-08-19" }),
      quickTask({ id: "q-today", startDate: "2026-08-20" }),
    ]);
    mocks.findCompletions.mockResolvedValue([{ taskId: "q-done", date: new Date("2026-08-19T00:00:00.000Z") }]);
    expect((await getDashboardData(new Date("2026-08-20T12:00:00.000Z"))).leftovers).toEqual([]);

    mocks.findUser.mockResolvedValue({ quickTaskCarryOver: true });
    mocks.findTasks.mockResolvedValue([quickTask({ id: "q-yesterday", startDate: "2026-08-19" })]);
    expect((await getDashboardData(new Date("2026-08-20T12:00:00.000Z"))).leftovers).toEqual([]);
  });

  it("carries pending one-offs from the last 7 days and drops older ones", async () => {
    mocks.findUser.mockResolvedValue({ quickTaskCarryOver: true });
    mocks.findTasks.mockResolvedValue([
      quickTask({ id: "q-old", startDate: "2026-08-13" }),
      quickTask({ id: "q-edge", startDate: "2026-08-14" }),
      quickTask({ id: "q-yesterday", startDate: "2026-08-19" }),
      quickTask({ id: "q-today", startDate: "2026-08-20" }),
    ]);

    const data = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"));

    expect(data.quickTaskCarryOver).toBe(true);
    expect(data.quickTasks.map(({ id, carried }) => ({ id, carried }))).toEqual([
      { id: "q-edge", carried: true },
      { id: "q-yesterday", carried: true },
      { id: "q-today", carried: false },
    ]);
  });

  it("does not carry a one-off that already has an earlier completion", async () => {
    mocks.findUser.mockResolvedValue({ quickTaskCarryOver: true });
    mocks.findTasks.mockResolvedValue([
      quickTask({ id: "q-done-pending", startDate: "2026-08-19" }),
      quickTask({ id: "q-done-today", startDate: "2026-08-19" }),
    ]);
    mocks.findCompletions.mockResolvedValue([
      { taskId: "q-done-pending", date: new Date("2026-08-19T00:00:00.000Z") },
      { taskId: "q-done-today", date: new Date("2026-08-20T00:00:00.000Z") },
    ]);

    const data = await getDashboardData(new Date("2026-08-20T12:00:00.000Z"));

    expect(data.quickTasks.map(({ id, carried, completed }) => ({ id, carried, completed }))).toEqual([
      { id: "q-done-today", carried: true, completed: true },
    ]);
  });
});

describe("streaks older than the history that is sent", () => {
  const now = new Date("2026-08-20T12:00:00.000Z");
  const routine = { ...dailyTask, timezone: "UTC", scheduledWeekdays: [], startDate: new Date("2026-01-01T00:00:00.000Z") };
  /** Done every day from the given one until yesterday, except those listed. */
  const doneSince = (taskId: string, since: string, except: string[] = []) => {
    const rows: Array<{ taskId: string; date: Date; count: number }> = [];
    for (let day = Date.parse(since); day < Date.parse("2026-08-20"); day += 86_400_000) {
      if (!except.includes(new Date(day).toISOString().slice(0, 10))) rows.push({ taskId, date: new Date(day), count: 1 });
    }
    return rows;
  };
  /** Answers like the database: only the tasks and days asked for. */
  const store = (rows: ReturnType<typeof doneSince>) => mocks.findCompletions.mockImplementation(async ({ where }) => rows.filter((row) =>
    where.taskId.in.includes(row.taskId) && (!where.date?.gte || row.date >= where.date.gte) && (!where.date?.lt || row.date < where.date.lt)));

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ user: { id: "user-1", name: "User", email: "santigs211@gmail.com", image: null } });
    mocks.findTasks.mockResolvedValue([routine]);
    mocks.findOldestTask.mockResolvedValue({ timezone: "UTC" });
    mocks.findPayments.mockResolvedValue([]);
    mocks.findUser.mockResolvedValue({ quickTaskCarryOver: false });
  });

  it("keeps counting past the twelve weeks", async () => {
    store(doneSince("daily-1", "2026-03-01", ["2026-02-28"]));
    const data = await getDashboardData(now);
    // From the first of March to the nineteenth of August; today is still open.
    expect(routineStreak(data.tasks[0])).toBe(172);
    expect(dayStreak(data.tasks, data.earlierDayStreak)).toBe(172);
  });

  it("does not look further back when it was broken recently", async () => {
    store(doneSince("daily-1", "2026-03-01", ["2026-08-10"]));
    const data = await getDashboardData(now);
    expect(routineStreak(data.tasks[0])).toBe(9);
    expect(mocks.findCompletions).toHaveBeenCalledTimes(1);
  });

  it("adds up days kept alive by different routines", async () => {
    mocks.findTasks.mockResolvedValue([routine, { ...routine, id: "daily-2" }]);
    store([...doneSince("daily-1", "2026-03-01", ["2026-08-10", "2026-04-02"]), ...doneSince("daily-2", "2026-04-01", ["2026-07-01", "2026-04-05"])]);
    const data = await getDashboardData(now);
    expect(data.tasks.map(routineStreak)).toEqual([9, 49]);
    expect(dayStreak(data.tasks, data.earlierDayStreak)).toBe(172);
  });
});

describe("getHistoryData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      user: { id: "user-1", name: "User", email: "santigs211@gmail.com", image: null },
    });
  });

  it("filters to soft-deleted projects and events and serializes them for history", async () => {
    mocks.findTasks.mockResolvedValue([
      {
        id: "project-1",
        userId: "user-1",
        type: "PROJECT",
        title: "Launch",
        description: "Ship it",
        startDate: new Date("2026-07-01T00:00:00.000Z"),
        deletedAt: new Date("2026-08-19T10:00:00.000Z"),
      },
      {
        id: "event-1",
        userId: "user-1",
        type: "EVENT",
        title: "Conference",
        description: null,
        startDate: new Date("2026-08-01T00:00:00.000Z"),
        deletedAt: new Date("2026-08-18T09:00:00.000Z"),
      },
    ]);

    const data = await getHistoryData();

    expect(mocks.findTasks).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        deletedAt: { not: null },
        type: { in: ["PROJECT", "EVENT"] },
      },
      orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
    });
    expect(data.user).toMatchObject({ id: "user-1" });
    expect(data.history).toEqual([
      {
        id: "project-1",
        kind: "PROJECT",
        title: "Launch",
        description: "Ship it",
        startDate: "2026-07-01",
        deletedAt: "2026-08-19T10:00:00.000Z",
      },
      {
        id: "event-1",
        kind: "EVENT",
        title: "Conference",
        description: null,
        startDate: "2026-08-01",
        deletedAt: "2026-08-18T09:00:00.000Z",
      },
    ]);
  });

  it("returns an empty history when no soft-deleted projects or events exist", async () => {
    mocks.findTasks.mockResolvedValue([]);

    await expect(getHistoryData()).resolves.toMatchObject({ history: [] });
  });
});
