import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  taskFindFirst: vi.fn(),
  taskCreate: vi.fn(),
  taskUpdate: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentUpdate: vi.fn(),
  categoryFindFirst: vi.fn(),
  prefFindUnique: vi.fn(),
  prefUpsert: vi.fn(),
  taskFindMany: vi.fn(),
  completionUpsert: vi.fn(),
  userFindUnique: vi.fn(),
  logUpdateMany: vi.fn(),
  noteFindMany: vi.fn(),
  paymentFindMany: vi.fn(),
  focusCreate: vi.fn(),
  checkinUpsert: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    task: { findFirst: mocks.taskFindFirst, create: mocks.taskCreate, update: mocks.taskUpdate, findMany: mocks.taskFindMany },
    taskCompletion: { findMany: vi.fn(async () => []), upsert: mocks.completionUpsert },
    user: { findUnique: mocks.userFindUnique },
    note: { findMany: mocks.noteFindMany },
    payment: { findFirst: mocks.paymentFindFirst, findMany: mocks.paymentFindMany, update: mocks.paymentUpdate },
    paymentCategory: { findFirst: mocks.categoryFindFirst },
    notificationPreference: { findUnique: mocks.prefFindUnique, upsert: mocks.prefUpsert },
    notificationLog: { findMany: vi.fn(async () => []), updateMany: mocks.logUpdateMany },
    telegramLink: { findUnique: vi.fn(async () => null) },
    trokoDevice: { findUnique: vi.fn(async () => null) },
    focusSession: { createMany: mocks.focusCreate },
    dayCheckin: { upsert: mocks.checkinUpsert },
    pushSubscription: { count: vi.fn(async () => 0) },
  },
}));

const { handleMcpMessage } = await import("../src/lib/mcp-server");
const { MCP_TOOLS } = await import("../src/lib/mcp-tools");
const { ALLOWED_APPLICATION_EMAIL, getCurrentUser } = await import("../src/lib/dal");
const { addDays, localDateKey } = await import("../src/lib/task-time");
const { runAsUser } = await import("../src/lib/request-user");

const USER = { id: "u1", name: "U", email: ALLOWED_APPLICATION_EMAIL, image: null };
const TZ = "America/Montevideo";
const day = (key: string) => new Date(`${key}T00:00:00Z`);

async function call(name: string, args: unknown = {}) {
  const reply = await runAsUser(USER, () =>
    handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, MCP_TOOLS));
  return reply?.result as { isError: boolean; content: [{ text: string }] };
}

const routine = {
  id: "r1", userId: "u1", type: "ROUTINE", frequency: "DAILY", targetCount: 3, scheduledWeekdays: [1, 3],
  title: "Agua", description: "Dos litros", reminderTime: "08:00", timezone: TZ, startDate: day("2026-01-05"),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue(null);
});

describe("runAsUser", () => {
  it("replaces the browser session only inside the call", async () => {
    expect(await runAsUser(USER, getCurrentUser)).toEqual(USER);
    expect(await getCurrentUser()).toBeNull();
  });

  it("still applies the allowlist", async () => {
    expect(await runAsUser({ ...USER, email: "otra@example.com" }, getCurrentUser)).toBeNull();
  });
});

describe("tool definitions", () => {
  it("have unique names and plain object schemas", async () => {
    const reply = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "tools/list" }, MCP_TOOLS);
    const { tools } = reply?.result as { tools: Array<{ name: string; inputSchema: Record<string, unknown> }> };
    expect(new Set(tools.map((tool) => tool.name)).size).toBe(tools.length);
    for (const { inputSchema } of tools) {
      expect(inputSchema).toMatchObject({ type: "object", additionalProperties: false });
      expect(inputSchema).not.toHaveProperty("anyOf");
    }
  });
});

describe("partial updates", () => {
  it("keeps the omitted fields of a routine and clears the null ones", async () => {
    mocks.taskFindFirst.mockResolvedValue(routine);
    expect(await call("editar_rutina", { taskId: "r1", title: "Tomar agua", reminderTime: null })).toMatchObject({ isError: false });
    expect(mocks.taskUpdate).toHaveBeenCalledWith({
      where: { id: "r1" },
      data: {
        type: "ROUTINE", title: "Tomar agua", description: "Dos litros", frequency: "DAILY", targetCount: 3,
        scheduledWeekdays: [1, 3], reminderTime: null, timezone: TZ, startDate: day("2026-01-05"),
      },
    });
  });

  it.each([["editar_rutina", "PROJECT"], ["editar_proyecto", "ROUTINE"], ["editar_evento", "ROUTINE"], ["editar_tarea_rapida", "ROUTINE"]])(
    "%s refuses a %s instead of converting it", async (name, type) => {
      mocks.taskFindFirst.mockResolvedValue({ ...routine, type });
      expect(await call(name, { taskId: "r1", title: "X" })).toMatchObject({ isError: true });
      expect(mocks.taskUpdate).not.toHaveBeenCalled();
    });

  it("keeps the reminder of a quick task when renaming it", async () => {
    mocks.taskFindFirst.mockResolvedValue({ ...routine, type: "ONE_OFF" });
    await call("editar_tarea_rapida", { taskId: "r1", title: "Llamar" });
    expect(mocks.taskUpdate).toHaveBeenCalledWith({ where: { id: "r1" }, data: { title: "Llamar", reminderTime: "08:00" } });
  });

  it("drops the installment count when a payment stops being in installments", async () => {
    mocks.categoryFindFirst.mockResolvedValue({ id: "c1" });
    mocks.paymentFindFirst.mockResolvedValue({
      id: "p1", title: "Heladera", note: "Visa", categoryId: "c1", kind: "INSTALLMENTS", amount: 500, dueDay: 10,
      startMonth: "2026-10", installmentsTotal: 6,
    });
    await call("editar_pago", { paymentId: "p1", amount: 700 });
    expect(mocks.paymentUpdate.mock.calls[0][0].data).toMatchObject({ note: "Visa", dueDay: 10, amount: 700, installmentsTotal: 6 });
    await call("editar_pago", { paymentId: "p1", kind: "MONTHLY" });
    expect(mocks.paymentUpdate.mock.calls[1][0].data).toMatchObject({ kind: "MONTHLY", installmentsTotal: null });
  });

  it("changes a single notification type", async () => {
    mocks.prefFindUnique.mockResolvedValue({
      timezone: TZ, pushEnabled: true, telegramEnabled: false, dailyDue: true, upcoming: true, overdue: false, weekly: true,
      inactivity: true, payments: true, weeklySummary: true, leadMinutes: 60, quietStart: "22:00", quietEnd: "08:00", maxPerDay: 4, inactivityDays: 5,
    });
    await call("configurar_notificaciones", { types: { weekly: false } });
    expect(mocks.prefUpsert.mock.calls[0][0].update).toEqual({
      timezone: TZ, pushEnabled: true, telegramEnabled: false, dailyDue: true, upcoming: true, overdue: false, weekly: false,
      inactivity: true, payments: true, weeklySummary: true, leadMinutes: 60, quietStart: "22:00", quietEnd: "08:00", maxPerDay: 4, inactivityDays: 5,
    });
  });
});

it("creates routines in the user's time zone", async () => {
  mocks.prefFindUnique.mockResolvedValue({ timezone: TZ });
  mocks.taskCreate.mockResolvedValue({ id: "r2" });
  await call("crear_rutina", { title: "Leer", frequency: "DAILY" });
  expect(mocks.taskCreate.mock.calls[0][0].data).toMatchObject({ userId: "u1", timezone: TZ, targetCount: 1, scheduledWeekdays: [] });
});

it("rejects a null count instead of treating it as zero", async () => {
  expect(await call("registrar_repeticiones", { taskId: "r1", count: null })).toMatchObject({ isError: true });
  expect(mocks.taskFindFirst).not.toHaveBeenCalled();
});

describe("marcar_tarea on quick tasks", () => {
  const today = localDateKey(new Date(), TZ);
  function quickTask(startKey: string, carryOver = false) {
    const task = { ...routine, id: "q1", type: "ONE_OFF", frequency: null, startDate: day(startKey), createdAt: day(startKey) };
    mocks.taskFindFirst.mockResolvedValue(task);
    mocks.taskFindMany.mockResolvedValue([task]);
    mocks.userFindUnique.mockResolvedValue({ quickTaskCarryOver: carryOver });
  }

  it.each([3, -3])("refuses to complete today a task from %i days away", async (offset) => {
    const ownDay = addDays(today, offset);
    quickTask(ownDay);
    const result = await call("marcar_tarea", { taskId: "q1" });
    expect(result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining(ownDay) }] });
    expect(mocks.completionUpsert).not.toHaveBeenCalled();
  });

  it("completes a carried task today", async () => {
    quickTask(addDays(today, -3), true);
    expect(await call("marcar_tarea", { taskId: "q1" })).toMatchObject({ isError: false });
    expect(mocks.completionUpsert.mock.calls[0][0].create.date).toEqual(day(today));
  });

  it("completes a past task on its own day only", async () => {
    const ownDay = addDays(today, -3);
    quickTask(ownDay);
    expect(await call("marcar_tarea", { taskId: "q1", dateKey: addDays(today, -2) })).toMatchObject({ isError: true });
    expect(await call("marcar_tarea", { taskId: "q1", dateKey: ownDay })).toMatchObject({ isError: false });
    expect(mocks.completionUpsert).toHaveBeenCalledTimes(1);
  });
});

it("snoozes only the user's own notifications", async () => {
  mocks.logUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  expect(await call("posponer_aviso", { notificationId: "n1" })).toMatchObject({ isError: false });
  expect(mocks.logUpdateMany.mock.calls[0][0].where).toEqual({ id: "n1", userId: "u1" });
  expect(await call("posponer_aviso", { notificationId: "n2" })).toMatchObject({ isError: true });
});

it("records a focus session that just ended", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-22T15:00:00.000Z"), toFake: ["Date"] });
  mocks.prefFindUnique.mockResolvedValue({ timezone: TZ });
  expect(await call("registrar_enfoque", { minutes: 30, title: "Leer" })).toMatchObject({ isError: false });
  expect(mocks.focusCreate.mock.calls[0][0].data[0]).toMatchObject({ userId: "u1", minutes: 30, title: "Leer", startedAt: new Date("2026-12-22T14:30:00.000Z"), date: day("2026-12-22") });
  vi.useRealTimers();
});

it("saves the mood of today when no day is given", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-23T01:00:00.000Z"), toFake: ["Date"] });
  mocks.prefFindUnique.mockResolvedValue({ timezone: TZ });
  await call("registrar_animo", { mood: 4 });
  expect(mocks.checkinUpsert.mock.calls[0][0]).toMatchObject({ where: { userId_date: { userId: "u1", date: day("2026-12-22") } }, update: { mood: 4 } });
  vi.useRealTimers();
});

describe("buscar", () => {
  it("looks through tasks, subtasks, notes and payments, only among what belongs to the user", async () => {
    const base = { frequency: null, undated: false, startDate: day("2026-01-05"), timezone: TZ, subtasks: [] };
    mocks.taskFindMany.mockResolvedValue([
      { ...base, id: "t1", type: "ONE_OFF", title: "Pintar la reja", undated: true },
      { ...base, id: "p1", type: "PROJECT", title: "Casa", subtasks: [{ id: "s1", title: "Pintar el baño" }] },
    ]);
    mocks.noteFindMany.mockResolvedValue([{ id: "n1", text: "Colores\n- pintar en verde", color: "yellow", pinned: false, createdAt: new Date(0) }]);
    mocks.paymentFindMany.mockResolvedValue([{ id: "y1", title: "Pintor", category: { name: "Casa" } }]);

    const found = JSON.parse((await call("buscar", { text: "PINT" })).content[0].text) as Array<{ id: string }>;
    expect(found.map((item) => item.id)).toEqual(["t1", "s1", "y1", "n1"]);
    for (const query of [mocks.taskFindMany, mocks.noteFindMany, mocks.paymentFindMany]) {
      expect(query.mock.calls[0][0].where).toMatchObject({ userId: "u1" });
    }
  });
});
