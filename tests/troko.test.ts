import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(), updateMany: vi.fn(), upsert: vi.fn(),
  dashboard: vi.fn(), week: vi.fn(), createQuickTaskFor: vi.fn(), createTask: vi.fn(), createEvent: vi.fn(), setItemCount: vi.fn(),
  saveFocusSession: vi.fn(), focusSessions: vi.fn(), saveCheckin: vi.fn(), updateQuickTask: vi.fn(), runListCommand: vi.fn(),
  calendarEvents: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { trokoDevice: { findUnique: mocks.findUnique, updateMany: mocks.updateMany, upsert: mocks.upsert } },
}));
vi.mock("@/lib/dal", () => ({
  getDashboardData: mocks.dashboard, getWeekData: mocks.week, requireCurrentUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/mcp-tasks", () => ({ createQuickTaskFor: mocks.createQuickTaskFor, getUserTimezone: async () => "America/Argentina/Buenos_Aires" }));
vi.mock("@/lib/google-calendar", async (original) => ({ ...await original<typeof import("@/lib/google-calendar")>(), calendarEvents: mocks.calendarEvents }));
vi.mock("@/lib/today-actions", () => ({ setItemCount: mocks.setItemCount }));
vi.mock("@/app/actions/day", () => ({ saveFocusSession: mocks.saveFocusSession, saveCheckin: mocks.saveCheckin }));
vi.mock("@/app/actions/quick-tasks", () => ({ updateQuickTask: mocks.updateQuickTask }));
vi.mock("@/lib/personal-data", () => ({ getFocusSessions: mocks.focusSessions }));
vi.mock("@/lib/troko-lists", () => ({ runListCommand: mocks.runListCommand }));
vi.mock("@/app/actions/tasks", () => ({ createTask: mocks.createTask }));
vi.mock("@/app/actions/events", () => ({ createEvent: mocks.createEvent }));

const { codeForToken, normalizeCode, saveTrokoCode, userForTroko } = await import("@/lib/troko-link");
const { runTrokoCommand } = await import("@/lib/troko-commands");
const { ALLOWED_APPLICATION_EMAIL } = await import("@/lib/allowlist");

const NOW = new Date("2026-12-29T01:00:00Z"); // Still the 28th in Buenos Aires.
const TOKEN = "ab".repeat(32);
const request = (token = TOKEN) => new Request("http://localhost/api/troko", { headers: { authorization: `Bearer ${token}` } });
const owner = { user: { id: "u1", name: "U", email: ALLOWED_APPLICATION_EMAIL, image: null } };

const quick = (id: string, title: string, extra = {}) => ({
  id, title, reminderTime: null, completed: false, carried: false, dateKey: "2026-12-28", todayKey: "2026-12-28", ...extra,
});
const daily = (id: string, title: string, count: number, target: number) => ({
  id, title, description: "privada", frequency: "DAILY", reminderTime: "08:00", targetCount: target, todayKey: "2026-12-28",
  scheduledOnSelectedDate: true, completedCountOnSelectedDate: count,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.calendarEvents.mockResolvedValue(null);
  mocks.focusSessions.mockResolvedValue([{ minutes: 25 }, { minutes: 20 }]);
  mocks.dashboard.mockResolvedValue({
    quickTasks: [quick("q1", "Comprar pan"), quick("q2", "Comprar café")],
    tasks: [daily("r1", "Tomar agua", 1, 3)],
    events: [], undatedTasks: [quick("q3", "Ordenar", { undated: true })],
    payments: { pendingCount: 2, pendingTotal: 987654 },
  });
});

describe("linking", () => {
  // The firmware computes the same code: keep this value in both tests.
  it("derives the code that Troko shows", () => {
    expect(codeForToken(TOKEN)).toMatchInlineSnapshot(`"K771C49C"`);
  });

  it("reads a code as people type it", () => {
    expect(normalizeCode(" abcd-1o1l ")).toBe("ABCD1011");
    expect(normalizeCode("ABC")).toBeNull();
    expect(normalizeCode("ABCDEFG!")).toBeNull();
  });

  it("keeps the code for ten minutes", async () => {
    expect(await saveTrokoCode("u1", "abcd-1234", NOW)).toEqual({ ok: true });
    expect(mocks.upsert.mock.calls[0][0].update).toEqual({ code: "ABCD1234", codeExpiresAt: new Date("2026-12-29T01:10:00Z") });
    expect(await saveTrokoCode("u1", "nope", NOW)).toEqual({ ok: false });
  });

  it("links the device whose code was typed, storing only a hash", async () => {
    mocks.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(owner);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    expect(await userForTroko(request(), NOW)).toEqual(owner.user);
    const { where, data } = mocks.updateMany.mock.calls[0][0];
    expect(where).toEqual({ code: codeForToken(TOKEN), codeExpiresAt: { gt: NOW } });
    expect(JSON.stringify(data)).not.toContain(TOKEN);
  });

  it("refuses unknown devices, malformed secrets and other accounts", async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.updateMany.mockResolvedValue({ count: 0 });
    expect(await userForTroko(request(), NOW)).toBeNull();
    expect(await userForTroko(request("short"), NOW)).toBeNull();
    mocks.findUnique.mockResolvedValue({ user: { ...owner.user, email: "otra@example.com" } });
    expect(await userForTroko(request(), NOW)).toBeNull();
  });
});

describe("commands", () => {
  it("reads today without payments or descriptions", async () => {
    const { ok, text } = await runTrokoCommand({ action: "agenda", date: "" }, NOW);
    expect(ok).toBe(true);
    expect(text).toContain("Hoy es 2026-12-28");
    expect(text).toContain("- [pendiente] 08:00 Tomar agua (1 de 3) {id r1}");
    expect(text).toContain("Enfoque de hoy: 45 min");
    expect(text).not.toMatch(/privada|987654|pago/i);
  });

  it("adds Google Calendar to the day, and goes on without it", async () => {
    const startsAt = new Date("2026-12-28T20:00:00Z");
    mocks.calendarEvents.mockResolvedValue([{ id: "e", title: "Dentista", startsAt, endsAt: startsAt, firstDay: "2026-12-28", lastDay: "2026-12-28" }]);
    expect((await runTrokoCommand({ action: "agenda", date: "" }, NOW)).text).toContain("Google Calendar:\n- 17:00 Dentista");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.calendarEvents.mockRejectedValue(new Error("down"));
    const { ok, text } = await runTrokoCommand({ action: "agenda", date: "" }, NOW);
    expect(ok).toBe(true);
    expect(text).toContain("Google Calendar no respondió");
    expect(text).toContain("Tomar agua");
  });

  it("tells how the routines are going", async () => {
    const points = ["21", "22", "23", "24", "25", "26", "27", "28"].map((day, index) => ({
      dateKey: `2026-12-${day}`, scheduled: day !== "26", completed: index > 3 && day !== "26" && day !== "28", count: 0,
    }));
    const gym = { ...daily("r1", "Gimnasio", 0, 1), history: { daily: { points } } };
    const read = { ...daily("r2", "Leer", 0, 3), frequency: "WEEKLY", completedInSelectedWeek: 2 };
    mocks.dashboard.mockResolvedValue({ tasks: [gym, read], earlierDayStreak: 0 });
    // The 24th was missed, the 26th it was not due and the 28th is not over.
    const line = "- Gimnasio: racha de 2 días, 2 de 5 en la última semana, 33% desde que empezó o en los últimos tres meses, hoy falta";
    expect(await runTrokoCommand({ action: "habits", task: "gim" }, NOW)).toEqual({ ok: true, text: line });
    expect((await runTrokoCommand({ action: "habits" }, NOW)).text).toBe(`Días seguidos con alguna rutina cumplida: 2\n${line}\n- Leer: 2 de 3 esta semana`);
    expect(await runTrokoCommand({ action: "habits", task: "nadar" }, NOW)).toMatchObject({ ok: false, text: expect.stringContaining("Gimnasio, Leer") });
  });

  it("adds a task for today when no day is said", async () => {
    expect(await runTrokoCommand({ action: "add", kind: "task", title: "Pan", date: "", time: "18:00" }, NOW)).toMatchObject({ ok: true });
    expect(mocks.createQuickTaskFor).toHaveBeenCalledWith("u1", { title: "Pan", dateKey: "2026-12-28", reminderTime: "18:00" }, NOW);
  });

  it("adds routines and events", async () => {
    await runTrokoCommand({ action: "add", kind: "routine", title: "Correr", weekdays: "1,3" }, NOW);
    expect(mocks.createTask.mock.calls[0][0]).toMatchObject({ type: "ROUTINE", frequency: "DAILY", scheduledWeekdays: [1, 3], startDate: "2026-12-28" });
    await runTrokoCommand({ action: "add", kind: "event", title: "Viaje", date: "2027-01-02", days: 5 }, NOW);
    expect(mocks.createEvent.mock.calls[0][0]).toMatchObject({ duration: 5, startDate: "2027-01-02", mode: "MANUAL" });
  });

  it("refuses days that are over or do not exist", async () => {
    expect(await runTrokoCommand({ action: "add", title: "Pan", date: "2026-12-27" }, NOW)).toMatchObject({ ok: false });
    expect(await runTrokoCommand({ action: "add", title: "Pan", date: "2026-02-31" }, NOW)).toMatchObject({ ok: false });
    expect(mocks.createQuickTaskFor).not.toHaveBeenCalled();
  });

  it("marks by id or by a title without accents, one repetition at a time", async () => {
    expect(await runTrokoCommand({ action: "mark", task: "r1" }, NOW)).toEqual({ ok: true, text: "Tomar agua: 2 de 3" });
    expect(mocks.setItemCount).toHaveBeenLastCalledWith(expect.objectContaining({ id: "r1" }), 2);
    expect(await runTrokoCommand({ action: "mark", task: "cafe" }, NOW)).toEqual({ ok: true, text: "Comprar café: hecha" });
    expect(mocks.setItemCount).toHaveBeenLastCalledWith(expect.objectContaining({ id: "q2" }), 1);
  });

  it("asks which one when the title is ambiguous", async () => {
    const { ok, text } = await runTrokoCommand({ action: "mark", task: "comprar" }, NOW);
    expect(ok).toBe(false);
    expect(text).toContain("{id q1}");
    expect(text).toContain("{id q2}");
    expect(mocks.setItemCount).not.toHaveBeenCalled();
  });

  const focus = {
    action: "focus", id: "3f2b8c1e-5a4d-4c6b-9e7f-0123456789ab", minutes: 25, startedAt: NOW.getTime() / 1000 - 1500,
  };

  it("records focus on the task that was named", async () => {
    expect(await runTrokoCommand({ ...focus, task: "cafe" }, NOW)).toEqual({ ok: true, text: "Enfoque registrado: 25 min en Comprar café" });
    expect(mocks.saveFocusSession).toHaveBeenCalledWith({
      id: focus.id, minutes: 25, startedAt: "2026-12-29T00:35:00.000Z", timezone: "America/Argentina/Buenos_Aires", taskId: "q2", title: "Comprar café",
    });
  });

  it("keeps what was said when it is not a single task", async () => {
    await runTrokoCommand({ ...focus, task: "comprar" }, NOW);
    expect(mocks.saveFocusSession).toHaveBeenLastCalledWith(expect.objectContaining({ taskId: null, title: "comprar" }));
    await runTrokoCommand(focus, NOW);
    expect(mocks.saveFocusSession).toHaveBeenLastCalledWith(expect.objectContaining({ taskId: null, title: "" }));
  });

  it("refuses focus with a wrong clock, and asks to retry after an internal error", async () => {
    expect(await runTrokoCommand({ ...focus, startedAt: 1000 }, NOW)).toEqual({ ok: false, text: "La hora de inicio no es válida" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.saveFocusSession.mockRejectedValue(Object.assign(new Error("x"), { name: "PrismaClientInitializationError" }));
    expect(await runTrokoCommand(focus, NOW)).toMatchObject({ ok: false, retry: true });
  });

  it("moves one task, or all the pending ones, to tomorrow", async () => {
    expect(await runTrokoCommand({ action: "move", task: "cafe", date: "" }, NOW)).toEqual({ ok: true, text: "Pasadas para mañana:\n- Comprar café" });
    expect(mocks.updateQuickTask).toHaveBeenCalledWith({ taskId: "q2", title: "Comprar café", reminderTime: null, dateKey: "2026-12-29" });
    mocks.updateQuickTask.mockClear();
    mocks.dashboard.mockResolvedValue({
      quickTasks: [quick("q1", "Pan", { reminderTime: "18:00" }), quick("q2", "Café", { completed: true })],
      tasks: [daily("r1", "Tomar agua", 1, 3)], events: [], undatedTasks: [quick("q3", "Ordenar", { undated: true })],
    });
    expect(await runTrokoCommand({ action: "move", task: "*", date: "2027-01-02" }, NOW)).toEqual({ ok: true, text: "Pasadas para el 2027-01-02:\n- Pan" });
    expect(mocks.updateQuickTask.mock.calls).toEqual([[{ taskId: "q1", title: "Pan", reminderTime: "18:00", dateKey: "2027-01-02" }]]);
  });

  it("does not move routines, nor anything to a day that is over", async () => {
    expect(await runTrokoCommand({ action: "move", task: "r1" }, NOW)).toMatchObject({ ok: false });
    expect(await runTrokoCommand({ action: "move", task: "q1", date: "2026-12-27" }, NOW)).toMatchObject({ ok: false });
    expect(mocks.updateQuickTask).not.toHaveBeenCalled();
  });

  it("records only the part of the day that was said", async () => {
    expect(await runTrokoCommand({ action: "mood", mood: 4, line: "" }, NOW)).toEqual({ ok: true, text: "Anotado: Bien" });
    expect(mocks.saveCheckin).toHaveBeenLastCalledWith({ dateKey: "2026-12-28", mood: 4 });
    await runTrokoCommand({ action: "mood", mood: 0, line: "Salí a correr" }, NOW);
    expect(mocks.saveCheckin).toHaveBeenLastCalledWith({ dateKey: "2026-12-28", line: "Salí a correr" });
    expect(await runTrokoCommand({ action: "mood" }, NOW)).toMatchObject({ ok: false });
    expect(mocks.saveCheckin).toHaveBeenCalledTimes(2);
  });

  it("splits the things of a list", async () => {
    mocks.runListCommand.mockResolvedValue("listo");
    expect(await runTrokoCommand({ action: "list", op: "add", list: "", items: "leche; queso 1,5 kg;" }, NOW)).toEqual({ ok: true, text: "listo" });
    expect(mocks.runListCommand).toHaveBeenCalledWith(
      expect.objectContaining({ op: "add", list: "", items: ["leche", "queso 1,5 kg"] }),
      { startDate: "2026-12-28", timezone: "America/Argentina/Buenos_Aires" },
    );
  });

  it("hides internal errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.dashboard.mockRejectedValue(Object.assign(new Error("SELECT secreto"), { name: "PrismaClientKnownRequestError" }));
    expect((await runTrokoCommand({ action: "agenda" }, NOW)).text).not.toContain("SELECT");
  });
});
