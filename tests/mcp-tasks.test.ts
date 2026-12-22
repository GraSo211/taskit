import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  completionFindMany: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
  userFindUnique: vi.fn(),
  prefFindUnique: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    task: { findMany: mocks.findMany, findFirst: mocks.findFirst, create: mocks.create },
    taskCompletion: { findMany: mocks.completionFindMany, upsert: mocks.upsert, deleteMany: mocks.deleteMany },
    user: { findUnique: mocks.userFindUnique },
    notificationPreference: { findUnique: mocks.prefFindUnique },
  },
}));

const { listTodayTasks, setTodayTaskDone, completeAllToday, createQuickTaskFor } = await import("../src/lib/mcp-tasks");

// Wednesday 2026-12-16, 09:30 in Córdoba (UTC-3).
const NOW = new Date("2026-12-16T12:30:00Z");
const TZ = "America/Argentina/Cordoba";
const day = (key: string) => new Date(`${key}T00:00:00Z`);

function routine(id: string, extra: Record<string, unknown> = {}) {
  return { id, type: "ROUTINE", frequency: "DAILY", targetCount: 1, scheduledWeekdays: [], title: id, reminderTime: null, timezone: TZ, startDate: day("2026-12-01"), createdAt: day("2026-12-01"), ...extra };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.userFindUnique.mockResolvedValue({ quickTaskCarryOver: false });
  mocks.completionFindMany.mockResolvedValue([]);
});

describe("listTodayTasks", () => {
  it("lists today's daily routines and quick tasks with their state", async () => {
    mocks.findMany.mockResolvedValue([
      routine("agua", { targetCount: 3, reminderTime: "08:00" }),
      routine("gym", { scheduledWeekdays: [1, 5] }),
      { ...routine("llamar"), type: "ONE_OFF", frequency: null, startDate: day("2026-12-16"), reminderTime: "18:00" },
      { ...routine("ayer"), type: "ONE_OFF", frequency: null, startDate: day("2026-12-15") },
    ]);
    mocks.completionFindMany.mockResolvedValue([{ taskId: "agua", date: day("2026-12-16"), count: 3 }]);

    const tasks = await listTodayTasks("u1", NOW);
    expect(tasks.map((task) => [task.id, task.done])).toEqual([["agua", true], ["llamar", false]]);
    expect(tasks[0]).toMatchObject({ kind: "routine", count: 3, target: 3, dateKey: "2026-12-16" });
    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: "u1", deletedAt: null }) }));
  });

  it("uses each task's own time zone for today", async () => {
    // 01:00 UTC on the 16th is still the 15th in Córdoba.
    mocks.findMany.mockResolvedValue([routine("leer")]);
    mocks.completionFindMany.mockResolvedValue([{ taskId: "leer", date: day("2026-12-15"), count: 1 }]);
    const [task] = await listTodayTasks("u1", new Date("2026-12-16T01:00:00Z"));
    expect(task).toMatchObject({ dateKey: "2026-12-15", done: true });
  });
});

describe("setTodayTaskDone", () => {
  it("fills a daily routine to its target", async () => {
    mocks.findFirst.mockResolvedValue(routine("agua", { targetCount: 3 }));
    const result = await setTodayTaskDone("u1", "agua", true, NOW);
    expect(mocks.findFirst).toHaveBeenCalledWith({ where: { id: "agua", userId: "u1", deletedAt: null, isActive: true } });
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { taskId: "agua", date: day("2026-12-16"), count: 3 } }));
    expect(result).toMatchObject({ done: true, dateKey: "2026-12-16" });
  });

  it("clears today's completion when unmarked", async () => {
    mocks.findFirst.mockResolvedValue(routine("agua"));
    await setTodayTaskDone("u1", "agua", false, NOW);
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { taskId: "agua", date: day("2026-12-16") } });
  });

  it("refuses tasks of another user or kind", async () => {
    mocks.findFirst.mockResolvedValue(null);
    await expect(setTodayTaskDone("u1", "x", true, NOW)).rejects.toThrow("Tarea no encontrada");
    mocks.findFirst.mockResolvedValue({ ...routine("p"), type: "PROJECT", frequency: null });
    await expect(setTodayTaskDone("u1", "p", true, NOW)).rejects.toThrow("Solo se pueden marcar");
  });
});

describe("completeAllToday", () => {
  it("completes only the pending tasks", async () => {
    mocks.findMany.mockResolvedValue([routine("agua"), routine("leer")]);
    mocks.completionFindMany.mockResolvedValue([{ taskId: "agua", date: day("2026-12-16"), count: 1 }]);
    mocks.findFirst.mockResolvedValue(routine("leer"));
    const result = await completeAllToday("u1", NOW);
    expect(result.completed).toBe(1);
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
  });
});

describe("createQuickTaskFor", () => {
  it("creates a quick task for today in the user's time zone", async () => {
    mocks.prefFindUnique.mockResolvedValue({ timezone: TZ });
    mocks.create.mockImplementation(async ({ data }) => ({ id: "q1", ...data }));
    const result = await createQuickTaskFor("u1", { title: "  Comprar piedras  ", reminderTime: "18:00" }, NOW);
    expect(mocks.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: "u1", type: "ONE_OFF", title: "Comprar piedras", reminderTime: "18:00", startDate: day("2026-12-16") }) });
    expect(result).toEqual({ id: "q1", title: "Comprar piedras", dateKey: "2026-12-16" });
  });

  it("accepts another date and falls back to the latest task's time zone", async () => {
    mocks.prefFindUnique.mockResolvedValue(null);
    mocks.findFirst.mockResolvedValue({ timezone: TZ });
    mocks.create.mockImplementation(async ({ data }) => ({ id: "q1", ...data }));
    await createQuickTaskFor("u1", { title: "Turno", dateKey: "2026-12-20" }, NOW);
    expect(mocks.create).toHaveBeenCalledWith({ data: expect.objectContaining({ startDate: day("2026-12-20"), timezone: expect.not.stringMatching("UTC") }) });
  });

  it("rejects an empty title", async () => {
    mocks.prefFindUnique.mockResolvedValue(null);
    await expect(createQuickTaskFor("u1", { title: "   " }, NOW)).rejects.toThrow();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
