import { describe, expect, it } from "vitest";

import { addDays } from "../src/lib/task-time";
import type { WeekDay, WeekItem } from "../src/lib/week-logic";
import { reviewWeek } from "../src/lib/week-review";


const item = (id: string, done: boolean, kind: WeekItem["kind"] = "ROUTINE"): WeekItem => ({
  key: id, id, kind, title: id, time: null, done, count: done ? 1 : 0, target: 1, tickKey: "2026-12-21", canTick: true, canMove: false,
});
const week = (start: string, days: WeekItem[][]): WeekDay[] =>
  Array.from({ length: 7 }, (_, index) => ({ dateKey: addDays(start, index), items: days[index] ?? [] }));
const nothing = { previousDays: week("2026-12-14", []), checkins: [], focusSessions: [] };

describe("reviewWeek", () => {
  const days = week("2026-12-21", [
    [item("agua", true), item("leer", false)],
    [item("agua", true), item("leer", true), item("banco", true, "QUICK")],
    [item("agua", false), item("leer", false)],
  ]);

  it("judges only the days already over", () => {
    const review = reviewWeek({ ...nothing, days, todayKey: "2026-12-23" });
    expect(review.best).toBe("2026-12-22");
    expect(review.kept).toEqual([{ title: "agua", done: 2, total: 2 }]);
    expect(review.hardest).toEqual({ title: "leer", done: 1, total: 2 });
  });

  it("compares with the same weekdays of the week before", () => {
    const previousDays = week("2026-12-14", [[item("agua", true)], [item("agua", false)], [item("agua", false)]]);
    // 4 of 5 against 1 of 2; Wednesday is still open.
    expect(reviewWeek({ ...nothing, days, previousDays, todayKey: "2026-12-23" }).change).toBe(30);
    expect(reviewWeek({ ...nothing, days, todayKey: "2026-12-23" }).change).toBeNull();
    expect(reviewWeek({ ...nothing, days, previousDays, todayKey: "2026-12-21" }).change).toBeNull();
  });

  it("adds the mood and the focus of each day of the week only", () => {
    const review = reviewWeek({
      ...nothing, days, todayKey: "2026-12-23",
      checkins: [{ dateKey: "2026-12-21", mood: 4, energy: null, line: null }, { dateKey: "2026-12-20", mood: 1, energy: null, line: null }],
      focusSessions: [{ dateKey: "2026-12-21", minutes: 25 }, { dateKey: "2026-12-21", minutes: 15 }, { dateKey: "2026-12-20", minutes: 60 }],
    });
    expect(review.days[0]).toMatchObject({ mood: 4, minutes: 40, done: 1, total: 2 });
    expect(review.minutes).toBe(40);
  });

  it("has nothing to say about an empty week", () => {
    expect(reviewWeek({ ...nothing, days: week("2026-12-21", []), todayKey: "2026-12-23" }))
      .toMatchObject({ best: null, change: null, kept: [], hardest: null, minutes: 0 });
  });
});
