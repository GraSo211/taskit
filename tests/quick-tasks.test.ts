import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getOwnedTask: vi.fn(),
  requireCurrentUser: vi.fn(),
  revalidatePath: vi.fn(),
  createTask: vi.fn(),
  createMany: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/dal", () => ({
  getOwnedTask: mocks.getOwnedTask,
  requireCurrentUser: mocks.requireCurrentUser,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    task: { create: mocks.createTask, createMany: mocks.createMany, update: mocks.updateTask, delete: mocks.deleteTask },
    taskCompletion: { upsert: mocks.upsert, deleteMany: mocks.deleteMany },
    user: { update: mocks.updateUser },
    $transaction: (work: Promise<unknown>[]) => Promise.all(work),
  },
}));

const {
  createCaptured,
  createQuickTask,
  deleteQuickTask,
  setQuickTaskCarryOver,
  setQuickTaskCompletion,
  updateQuickTask,
} = await import("../src/app/actions/quick-tasks");
const {
  createQuickTaskSchema,
  quickTaskCompletionSchema,
} = await import("../src/lib/task-validation");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireCurrentUser.mockResolvedValue({ id: "user-1" });
  mocks.getOwnedTask.mockResolvedValue({ id: "quick-1", type: "ONE_OFF", timezone: "UTC" });
  mocks.createTask.mockResolvedValue({ id: "quick-1" });
  mocks.updateTask.mockResolvedValue({ id: "quick-1" });
  mocks.deleteTask.mockResolvedValue({ id: "quick-1" });
  mocks.upsert.mockResolvedValue({ id: "completion-1" });
  mocks.deleteMany.mockResolvedValue({ count: 1 });
  mocks.updateUser.mockResolvedValue({ id: "user-1" });
});

describe("quick task schemas", () => {
  it("validates and normalizes create input", () => {
    expect(createQuickTaskSchema.parse({
      title: "  Page 19  ",
      reminderTime: "07:05",
      dateKey: "2026-12-02",
      timezone: "America/New_York",
    })).toEqual({
      title: "Page 19",
      reminderTime: "07:05",
      dateKey: "2026-12-02",
      timezone: "America/New_York",
    });
    expect(createQuickTaskSchema.parse({ title: "Read" })).toMatchObject({ timezone: "UTC" });
    expect(() => createQuickTaskSchema.parse({ title: "Read", reminderTime: "7:05" })).toThrow();
    expect(() => createQuickTaskSchema.parse({ title: "Read", dateKey: "2026-02-30" })).toThrow();
    expect(() => createQuickTaskSchema.parse({ title: " " })).toThrow();
  });

  it("rejects a non-boolean completion", () => {
    expect(quickTaskCompletionSchema.parse({
      taskId: "quick-1",
      dateKey: "2026-12-02",
      completed: true,
    })).toEqual({ taskId: "quick-1", dateKey: "2026-12-02", completed: true });
    expect(() => quickTaskCompletionSchema.parse({
      taskId: "quick-1",
      dateKey: "2026-12-02",
      completed: "yes",
    })).toThrow();
  });
});

describe("createQuickTask", () => {
  it("creates a one-off task on the requested civil date", async () => {
    await expect(createQuickTask({
      title: "Ejercicio página 19",
      reminderTime: "18:30",
      dateKey: "2026-12-02",
      timezone: "America/New_York",
    })).resolves.toEqual({ id: "quick-1" });

    expect(mocks.createTask).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        type: "ONE_OFF",
        frequency: null,
        targetCount: 1,
        scheduledWeekdays: [],
        title: "Ejercicio página 19",
        description: null,
        reminderTime: "18:30",
        timezone: "America/New_York",
        startDate: new Date("2026-12-02T00:00:00.000Z"),
        undated: false,
      },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/daily");
  });
});

describe("updateQuickTask / deleteQuickTask", () => {
  it("updates only title and reminder time for an owned one-off task", async () => {
    await expect(updateQuickTask({
      taskId: "quick-1",
      title: "Corrected title",
      reminderTime: null,
    })).resolves.toEqual({ id: "quick-1" });

    expect(mocks.getOwnedTask).toHaveBeenCalledWith("quick-1", "user-1");
    expect(mocks.updateTask).toHaveBeenCalledWith({
      where: { id: "quick-1" },
      data: { title: "Corrected title", reminderTime: null },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/daily");
  });

  it("rejects tasks that are not one-off", async () => {
    mocks.getOwnedTask.mockResolvedValueOnce({ id: "routine-1", type: "ROUTINE", timezone: "UTC" });

    await expect(updateQuickTask({ taskId: "routine-1", title: "Nope" })).rejects.toThrow(
      "Quick task not found",
    );
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });

  it("rejects a task owned by another user", async () => {
    mocks.getOwnedTask.mockResolvedValueOnce(null);

    await expect(deleteQuickTask({ taskId: "other-task" })).rejects.toThrow("Quick task not found");
    expect(mocks.deleteTask).not.toHaveBeenCalled();
  });

  it("hard deletes an owned one-off task", async () => {
    await expect(deleteQuickTask({ taskId: "quick-1" })).resolves.toEqual({ id: "quick-1" });
    expect(mocks.deleteTask).toHaveBeenCalledWith({ where: { id: "quick-1" } });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/daily");
  });
});

describe("setQuickTaskCompletion", () => {
  it("rejects a future completion date in the task timezone", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T12:00:00.000Z"));

    await expect(setQuickTaskCompletion({
      taskId: "quick-1",
      dateKey: "2026-12-03",
      completed: true,
    })).rejects.toThrow("cannot be in the future");
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("sets and clears a single completion", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T12:00:00.000Z"));
    const input = { taskId: "quick-1", dateKey: "2026-12-02", completed: true };

    await expect(setQuickTaskCompletion(input)).resolves.toEqual({ completed: true });
    expect(mocks.upsert).toHaveBeenCalledWith({
      where: { taskId_date: { taskId: "quick-1", date: new Date("2026-12-02T00:00:00.000Z") } },
      create: { taskId: "quick-1", date: new Date("2026-12-02T00:00:00.000Z"), count: 1 },
      update: { count: 1 },
    });

    await expect(setQuickTaskCompletion({ ...input, completed: false })).resolves.toEqual({
      completed: false,
    });
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { taskId: "quick-1", date: new Date("2026-12-02T00:00:00.000Z") },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/daily");
    vi.useRealTimers();
  });

  it("rejects tasks that are not one-off", async () => {
    mocks.getOwnedTask.mockResolvedValueOnce({ id: "event-1", type: "EVENT", timezone: "UTC" });

    await expect(setQuickTaskCompletion({
      taskId: "event-1",
      dateKey: "2026-12-02",
      completed: true,
    })).rejects.toThrow("Quick task not found");
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});

describe("setQuickTaskCarryOver", () => {
  it("stores the flag and revalidates daily", async () => {
    await expect(setQuickTaskCarryOver({ enabled: true })).resolves.toEqual({ enabled: true });
    expect(mocks.updateUser).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { quickTaskCarryOver: true },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/daily");
  });
});

describe("moving a quick task to another day", () => {
  it("changes the day and leaves it pending", async () => {
    await updateQuickTask({ taskId: "quick-1", title: "Pan", reminderTime: "09:00", dateKey: "2999-01-02" });
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { taskId: "quick-1" } });
    expect(mocks.updateTask).toHaveBeenCalledWith({
      where: { id: "quick-1" },
      data: { title: "Pan", reminderTime: "09:00", undated: false, focusDate: null, startDate: new Date("2999-01-02T00:00:00.000Z") },
    });
  });

  it("rejects past days", async () => {
    await expect(updateQuickTask({ taskId: "quick-1", title: "Pan", dateKey: "2020-01-02" })).rejects.toThrow("in the past");
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });
});

describe("tasks without a day", () => {
  it("creates one, but never with a time", async () => {
    await createQuickTask({ title: "Renovar pasaporte", dateKey: null });
    expect(mocks.createTask).toHaveBeenCalledWith({ data: expect.objectContaining({ undated: true, reminderTime: null }) });
    await expect(createQuickTask({ title: "Pasaporte", dateKey: null, reminderTime: "09:00" })).rejects.toThrow();
  });

  it("takes the day away from a task", async () => {
    await updateQuickTask({ taskId: "quick-1", title: "Pan", dateKey: null });
    expect(mocks.updateTask).toHaveBeenCalledWith({
      where: { id: "quick-1" },
      data: { title: "Pan", reminderTime: null, undated: true, focusDate: null },
    });
  });

  it("does not accept a time while there is no day", async () => {
    mocks.getOwnedTask.mockResolvedValueOnce({ id: "quick-1", type: "ONE_OFF", timezone: "UTC", undated: true });
    await expect(updateQuickTask({ taskId: "quick-1", title: "Pan", reminderTime: "09:00" })).rejects.toThrow("without a day");
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });
});

describe("createCaptured", () => {
  it("saves tasks and routines together", async () => {
    mocks.createMany.mockResolvedValue({ count: 2 });
    await expect(createCaptured({ timezone: "UTC", items: [
      { kind: "TASK", title: "Flores", dateKey: null, reminderTime: null },
      { kind: "ROUTINE", title: "Gym", weekdays: [5, 1, 3], reminderTime: "07:00" },
    ] })).resolves.toEqual({ created: 2 });
    const [{ data }] = mocks.createMany.mock.calls[0];
    expect(data[0]).toMatchObject({ userId: "user-1", type: "ONE_OFF", undated: true });
    expect(data[1]).toMatchObject({ userId: "user-1", type: "ROUTINE", frequency: "DAILY", scheduledWeekdays: [1, 3, 5], reminderTime: "07:00" });
  });

  it("saves nothing when a line is invalid", async () => {
    await expect(createCaptured({ timezone: "UTC", items: [
      { kind: "TASK", title: "Bien", dateKey: null }, { kind: "TASK", title: "x".repeat(121), dateKey: null },
    ] })).rejects.toThrow();
    expect(mocks.createMany).not.toHaveBeenCalled();
  });
});
