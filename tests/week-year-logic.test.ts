import { describe, expect, it } from "vitest";

import { applyWeekPatch, buildWeek, monthGrid } from "../src/lib/week-logic";
import { summarizeYear } from "../src/lib/year-logic";

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const base = {
  id: "t", type: "ONE_OFF", title: "Tarea", frequency: null, targetCount: 1, scheduledWeekdays: [] as number[],
  reminderTime: null, timezone: "UTC", startDate: day("2026-12-22"), eventMode: null, eventDuration: null,
  eventFailurePolicy: null, eventDayMarks: [],
};
// Wednesday.
const now = new Date("2026-12-23T12:00:00.000Z");
const week = (tasks: Parameters<typeof buildWeek>[0]["tasks"], completions: Parameters<typeof buildWeek>[0]["completions"] = []) =>
  buildWeek({ weekStart: "2026-12-21", tasks, completions, now });
const ids = (days: ReturnType<typeof buildWeek>) => days.map((entry) => entry.items.map((item) => item.id));

describe("buildWeek", () => {
  it("puts each thing on its days, by hour", () => {
    const days = week([
      { ...base, id: "q" },
      { ...base, id: "r", type: "ROUTINE", frequency: "DAILY", scheduledWeekdays: [2, 4], reminderTime: "08:00", startDate: day("2026-12-01") },
      { ...base, id: "e", type: "EVENT", startDate: day("2026-12-26"), eventMode: "MANUAL", eventDuration: 5, eventFailurePolicy: "STOP" },
      { ...base, id: "goal", type: "ROUTINE", frequency: "WEEKLY", startDate: day("2026-12-01") },
    ]);
    expect(ids(days)).toEqual([[], ["r", "q"], [], ["r"], [], ["e"], ["e"]]);
    expect(days[1].items[0]).toMatchObject({ canTick: true, canMove: false });
    expect(days[3].items[0]).toMatchObject({ canTick: false });
  });

  it("knows on which day a carried task was ticked", () => {
    const [item] = week([base], [{ taskId: "t", date: day("2026-12-23"), count: 1 }])[1].items;
    expect(item).toMatchObject({ done: true, tickKey: "2026-12-23", canMove: false });
  });

  it("leaves out event days blocked by a failure", () => {
    const days = week([{
      ...base, type: "EVENT", startDate: day("2026-12-21"), eventMode: "MANUAL", eventDuration: 4, eventFailurePolicy: "STOP",
      eventDayMarks: [{ date: day("2026-12-21"), outcome: "FAILED" }],
    }]);
    expect(ids(days)).toEqual([["t"], [], [], [], [], [], []]);
  });
});

describe("applyWeekPatch", () => {
  it("moves a task to another day, out of the week, or into it", () => {
    const days = week([base]);
    expect(ids(applyWeekPatch(days, { kind: "move", id: "t", dateKey: "2026-12-25" }))[4]).toEqual(["t"]);
    expect(ids(applyWeekPatch(days, { kind: "move", id: "t", dateKey: null })).flat()).toEqual([]);
    const item = { ...days[1].items[0], id: "u", key: "quick-u" };
    expect(ids(applyWeekPatch(days, { kind: "schedule", item, dateKey: "2026-12-24" }))[3]).toEqual(["u"]);
  });
});

describe("summarizeYear", () => {
  it("covers every day and scales to the fullest one", () => {
    const summary = summarizeYear(2028, "2028-03-01", ["2028-02-29", "2028-02-29", "2028-02-29", "2028-02-29", "2028-03-01"]);
    expect(summary.days).toHaveLength(366);
    expect(summary).toMatchObject({ total: 5, activeDays: 2 });
    expect(summary.months[1]).toEqual({ month: 2, total: 4, activeDays: 1 });
    expect(summary.days.find((entry) => entry.dateKey === "2028-02-29")?.level).toBe(4);
    expect(summary.days.find((entry) => entry.dateKey === "2028-03-01")?.level).toBe(1);
  });

  it("is empty but complete without data", () => {
    const summary = summarizeYear(2026, "2026-12-23", []);
    expect(summary.days.every((entry) => entry.level === 0)).toBe(true);
  });
});

describe("monthGrid", () => {
  it("covers whole weeks from Monday", () => {
    expect(monthGrid("2026-12")).toEqual({ start: "2026-11-30", length: 35 });
    expect(monthGrid("2027-02")).toEqual({ start: "2027-02-01", length: 28 });
    expect(monthGrid("2026-08")).toEqual({ start: "2026-07-27", length: 42 });
  });
});
