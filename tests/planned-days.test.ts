import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findTasks: vi.fn(), findOldestTask: vi.fn(), findCompletions: vi.fn(), findMarks: vi.fn(), findPayments: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    task: { findMany: mocks.findTasks, findFirst: mocks.findOldestTask },
    taskCompletion: { findMany: mocks.findCompletions },
    eventDayMark: { findMany: mocks.findMarks },
    payment: { findMany: mocks.findPayments },
  },
}));
const { currentTasksFilter, getMonthData, getWeekData, getYearData } = await import("../src/lib/dal");
const { ALLOWED_APPLICATION_EMAIL } = await import("../src/lib/allowlist");
const { runAsUser } = await import("../src/lib/request-user");

const asUser = <T>(work: () => Promise<T>) => runAsUser({ id: "u1", name: "Ana", email: ALLOWED_APPLICATION_EMAIL, image: null }, work);
const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const quick = (id: string, startDate: string) => ({
  id, type: "ONE_OFF", title: id, frequency: null, targetCount: 1, scheduledWeekdays: [], reminderTime: null, timezone: "America/Argentina/Cordoba",
  startDate: day(startDate), eventMode: null, eventDuration: null, eventFailurePolicy: null, eventDayMarks: [],
});
// 01:30 UTC of Monday 28 is still Sunday 27 in Córdoba, so the week is another.
const sundayNight = new Date("2026-12-28T01:30:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findTasks.mockResolvedValue([]);
  mocks.findOldestTask.mockResolvedValue({ timezone: "America/Argentina/Cordoba" });
  mocks.findCompletions.mockResolvedValue([]);
  mocks.findMarks.mockResolvedValue([]);
  mocks.findPayments.mockResolvedValue([]);
});

/** The dates between which the one-off tasks were asked for. */
const askedDates = () => {
  const { startDate } = mocks.findTasks.mock.calls[0][0].where.OR[1];
  return [startDate.gte, startDate.lt].map((date: Date) => date.toISOString().slice(0, 10));
};

describe("getWeekData", () => {
  it("shows the week of the user's own day, with the one before", async () => {
    mocks.findTasks.mockResolvedValue([quick("domingo", "2026-12-27"), quick("anterior", "2026-12-14")]);
    const data = await asUser(() => getWeekData(sundayNight));
    expect(data.todayKey).toBe("2026-12-27");
    expect(data.days.map(({ dateKey }) => dateKey)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(data.days[6].items.map(({ id }) => id)).toEqual(["domingo"]);
    expect(data.previousDays[0]).toMatchObject({ dateKey: "2026-12-14", items: [{ id: "anterior" }] });
  });

  it("asks for tasks wide enough to cover it in any timezone", async () => {
    await asUser(() => getWeekData(sundayNight));
    expect(askedDates()).toEqual(["2026-12-14", "2027-01-04"]);
  });

  it("goes to the week of a given day", async () => {
    const data = await asUser(() => getWeekData(sundayNight, "2026-10-07"));
    expect(data.days[0].dateKey).toBe("2026-10-05");
    expect(askedDates()).toEqual(["2026-09-28", "2026-10-12"]);
  });
});

describe("getMonthData", () => {
  it("gives whole weeks around the month and places the payments that have a day", async () => {
    const payment = { title: "Luz", categoryId: "c1", category: { name: "Casa" }, kind: "RECURRING", amount: 100, startMonth: "2026-01", installmentsTotal: null, months: [] };
    mocks.findPayments.mockResolvedValue([{ ...payment, id: "p1", dueDay: 31 }, { ...payment, id: "p2", dueDay: null }]);
    const data = await asUser(() => getMonthData(sundayNight, "2026-11"));
    expect(data.monthKey).toBe("2026-11");
    expect(data.days.length % 7).toBe(0);
    expect(data.days.some(({ dateKey }) => dateKey === "2026-11-01")).toBe(true);
    expect(data.payments).toEqual([{ id: "p1", title: "Luz", amount: 100, dateKey: "2026-11-30", paid: false }]);
  });

  it("falls back to the current month when the address makes no sense", async () => {
    // First of January in UTC, still December in Córdoba.
    const data = await asUser(() => getMonthData(new Date("2027-01-01T01:00:00.000Z"), "2026-99"));
    expect(data.monthKey).toBe("2026-12");
    expect(data.todayKey).toBe("2026-12-31");
  });
});

describe("getYearData", () => {
  it("counts a routine only on the days its target was reached", async () => {
    mocks.findCompletions.mockResolvedValue([
      { date: day("2026-03-02"), count: 1, task: { targetCount: 3 } },
      { date: day("2026-03-03"), count: 3, task: { targetCount: 3 } },
    ]);
    mocks.findMarks.mockResolvedValue([{ date: day("2026-03-03") }]);
    const { summary } = await asUser(() => getYearData(sundayNight));
    expect(summary).toMatchObject({ year: 2026, activeDays: 1, total: 2 });
    expect(mocks.findCompletions.mock.calls[0][0].where.date).toEqual({ gte: day("2026-01-01"), lt: day("2027-01-01") });
  });

  it("does not open a year that has not come", async () => {
    await asUser(() => getYearData(sundayNight, 2030));
    expect(mocks.findCompletions.mock.calls[0][0].where.date.gte).toEqual(day("2026-01-01"));
  });
});

describe("currentTasksFilter", () => {
  it("leaves out old one-off tasks but keeps those that can still be carried over", () => {
    const [others, undated, recent] = currentTasksFilter(new Date("2026-12-27T12:00:00.000Z")).OR!;
    expect(others).toEqual({ type: { not: "ONE_OFF" } });
    expect(undated).toEqual({ undated: true, completions: { none: { date: { lt: day("2026-12-26") } } } });
    expect(recent).toEqual({ undated: false, startDate: { gte: day("2026-12-20"), lte: day("2026-12-28") } });
  });

  it("adds the day being looked at", () => {
    expect(currentTasksFilter(new Date("2026-12-27T12:00:00.000Z"), "2024-02-29").OR).toContainEqual({ undated: false, startDate: day("2024-02-29") });
  });
});
