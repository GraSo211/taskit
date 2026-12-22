import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  linkFindUnique: vi.fn(), logFindFirst: vi.fn(), taskFindFirst: vi.fn(), paymentFindFirst: vi.fn(),
  setWeeklyCompletionCount: vi.fn(), completionUpsert: vi.fn(), weeklyFindUnique: vi.fn(),
  setEventDayOutcome: vi.fn(), setPaymentMonth: vi.fn(), createQuickTaskFor: vi.fn(),
  send: vi.fn(), edit: vi.fn(), answer: vi.fn(),
}));

vi.mock("@/app/actions/events", () => ({ setEventDayOutcome: mocks.setEventDayOutcome }));
vi.mock("@/app/actions/payments", () => ({ setPaymentMonth: mocks.setPaymentMonth }));
vi.mock("@/app/actions/quick-tasks", () => ({ deleteQuickTask: vi.fn(), setQuickTaskCompletion: vi.fn() }));
vi.mock("@/app/actions/tasks", () => ({ setDailyCompletionCount: vi.fn(), setWeeklyCompletionCount: mocks.setWeeklyCompletionCount }));
vi.mock("@/lib/dal", () => ({ getDashboardData: vi.fn() }));
vi.mock("@/lib/mcp-tasks", () => ({ createQuickTaskFor: mocks.createQuickTaskFor, getUserTimezone: async () => "UTC" }));
vi.mock("@/lib/telegram", () => ({ sendTelegramMessage: mocks.send, editTelegramMessage: mocks.edit, answerCallbackQuery: mocks.answer }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    telegramLink: { findUnique: mocks.linkFindUnique },
    notificationLog: { findFirst: mocks.logFindFirst },
    task: { findFirst: mocks.taskFindFirst },
    taskCompletion: { upsert: mocks.completionUpsert },
    weeklyTaskProgress: { findUnique: mocks.weeklyFindUnique },
    payment: { findFirst: mocks.paymentFindFirst },
  },
}));

const { handleTelegramUpdate } = await import("@/lib/telegram-bot");
const NOW = new Date("2027-01-02T00:30:00Z");
const press = (data: string, rows: { text: string; callback_data: string }[][] = []) => handleTelegramUpdate({
  callback_query: { id: "q1", data, message: { message_id: 5, text: "Aviso", chat: { id: 7 }, reply_markup: { inline_keyboard: rows } } },
}, NOW);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.linkFindUnique.mockResolvedValue({ user: { id: "u1", name: "U", email: "u@example.com", image: null } });
  mocks.createQuickTaskFor.mockResolvedValue({ id: "t1" });
});

describe("telegram bot", () => {
  it("saves a message as a quick task and echoes how it was read", async () => {
    await handleTelegramUpdate({ message: { text: "Comprar pan mañana 18:00", chat: { id: 7 } } }, NOW);
    expect(mocks.createQuickTaskFor).toHaveBeenCalledWith("u1", { title: "Comprar pan", reminderTime: "18:00", dateKey: "2027-01-03" }, NOW);
    expect(mocks.send).toHaveBeenCalledWith("7", "Anotada: Comprar pan\nMañana, 18:00", [[{ text: "Deshacer", callback_data: "undo:t1" }]]);
  });

  it("saves nothing for a chat that is not linked", async () => {
    mocks.linkFindUnique.mockResolvedValue(null);
    await handleTelegramUpdate({ message: { text: "Comprar pan", chat: { id: 99 } } }, NOW);
    await press("pay:l1:p1");
    expect(mocks.createQuickTaskFor).not.toHaveBeenCalled();
    expect(mocks.setPaymentMonth).not.toHaveBeenCalled();
  });

  it("marks the event day the notice was about, even past midnight", async () => {
    mocks.logFindFirst.mockResolvedValue({ id: "l1", userId: "u1", type: "OVERDUE", taskId: "e1", slotKey: "2027-01-01", title: "Reto" });
    mocks.taskFindFirst.mockResolvedValue({ id: "e1", type: "EVENT", timezone: "UTC", startDate: new Date("2026-12-30T00:00:00Z") });
    await press("done:l1");
    expect(mocks.setEventDayOutcome).toHaveBeenCalledWith({ taskId: "e1", dateKey: "2027-01-01", outcome: "COMPLETED" });
  });

  it("counts a routine for the day or week of its notice", async () => {
    const routine = { id: "r1", type: "ROUTINE", timezone: "UTC", targetCount: 2, startDate: new Date("2026-01-01T00:00:00Z") };
    mocks.logFindFirst.mockResolvedValue({ id: "l1", userId: "u1", type: "DAILY_DUE", taskId: "r1", slotKey: "2027-01-01", title: "Leer" });
    mocks.taskFindFirst.mockResolvedValue({ ...routine, frequency: "DAILY" });
    await press("done:l1");
    expect(mocks.completionUpsert.mock.calls[0][0].create).toEqual({ taskId: "r1", date: new Date("2027-01-01T00:00:00Z"), count: 2 });

    // Sunday 27 December belongs to the week of Monday 21.
    mocks.logFindFirst.mockResolvedValue({ id: "l1", userId: "u1", type: "WEEKLY", taskId: "r1", slotKey: "2026-12-27", title: "Correr" });
    mocks.taskFindFirst.mockResolvedValue({ ...routine, frequency: "WEEKLY" });
    mocks.weeklyFindUnique.mockResolvedValue(null);
    await press("done:l1");
    expect(mocks.setWeeklyCompletionCount).toHaveBeenCalledWith({ taskId: "r1", weekStart: "2026-12-21", count: 1 });
  });

  it("pays the month of the notice and keeps the other payments' buttons", async () => {
    mocks.logFindFirst.mockResolvedValue({ id: "l1", userId: "u1", type: "PAYMENT_DUE", taskId: "", slotKey: "2026-12-31:late", title: "Venció" });
    mocks.paymentFindFirst.mockResolvedValue({ title: "Luz" });
    const other = [{ text: "Pagado: Gas", callback_data: "pay:l1:p2" }];
    await press("pay:l1:p1", [[{ text: "Pagado: Luz", callback_data: "pay:l1:p1" }], other]);
    expect(mocks.setPaymentMonth).toHaveBeenCalledWith({ paymentId: "p1", monthKey: "2026-12", paid: true });
    expect(mocks.edit).toHaveBeenCalledWith("7", 5, "Aviso\n✅ Pagado: Luz", [other]);
  });

  it("answers once, with the reason, when something fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.logFindFirst.mockRejectedValue(new Error("db"));
    await press("done:l1");
    expect(mocks.answer.mock.calls).toEqual([["q1", "No se pudo completar la acción"]]);
  });
});
