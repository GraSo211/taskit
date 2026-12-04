import { describe, expect, it } from "vitest";

import {
  collectNotificationCandidates,
  DEFAULT_NOTIFICATION_PREFERENCES,
  isQuietHours,
  zonedTimeToUtc,
  type NotifiableTask,
  type NotificationPreferences,
} from "@/lib/notification-logic";
import { dateKeyToDbDate } from "@/lib/task-time";

const TZ = "Europe/Madrid";

function task(overrides: Partial<NotifiableTask> = {}): NotifiableTask {
  return {
    id: "t1",
    title: "Leer",
    type: "ROUTINE",
    frequency: "DAILY",
    targetCount: 1,
    scheduledWeekdays: [],
    reminderTime: "08:00",
    timezone: TZ,
    startDate: dateKeyToDbDate("2026-01-01"),
    isActive: true,
    ...overrides,
  };
}

const notAbandoned = [{ taskId: "t1", dateKey: "2026-06-30", count: 1 }];

function collect(
  now: string,
  tasks: NotifiableTask[],
  options: {
    completions?: { taskId: string; dateKey: string; count: number }[];
    weeklyProgress?: { taskId: string; weekStart: string; achievedCount: number }[];
    preferences?: Partial<NotificationPreferences>;
  } = {},
) {
  return collectNotificationCandidates({
    now: new Date(now),
    tasks,
    completions: options.completions ?? [],
    weeklyProgress: options.weeklyProgress ?? [],
    preferences: { ...DEFAULT_NOTIFICATION_PREFERENCES, timezone: TZ, ...options.preferences },
  });
}

describe("zonedTimeToUtc", () => {
  it("applies the summer offset", () => {
    expect(zonedTimeToUtc("2026-07-01", 8 * 60, TZ).toISOString()).toBe("2026-07-01T06:00:00.000Z");
  });

  it("applies the winter offset", () => {
    expect(zonedTimeToUtc("2026-01-15", 8 * 60, TZ).toISOString()).toBe("2026-01-15T07:00:00.000Z");
  });
});

describe("isQuietHours", () => {
  it("handles a window that crosses midnight", () => {
    expect(isQuietHours(new Date("2026-07-01T22:30:00Z"), TZ, "23:00", "07:00")).toBe(true);
    expect(isQuietHours(new Date("2026-07-01T10:00:00Z"), TZ, "23:00", "07:00")).toBe(false);
  });
});

describe("collectNotificationCandidates", () => {
  it("reminds a daily task at its clock time only", () => {
    const before = collect("2026-07-01T05:30:00Z", [task()], { completions: notAbandoned });
    expect(before).toHaveLength(0);

    const due = collect("2026-07-01T06:05:00Z", [task()], { completions: notAbandoned });
    expect(due.map((c) => c.type)).toEqual(["DAILY_DUE"]);
    expect(due[0].slotKey).toBe("2026-07-01");
  });

  it("skips completed daily tasks", () => {
    const due = collect("2026-07-01T10:00:00Z", [task()], {
      completions: [{ taskId: "t1", dateKey: "2026-07-01", count: 1 }],
    });
    expect(due).toHaveLength(0);
  });

  it("skips days the task is not scheduled", () => {
    const due = collect("2026-07-04T10:00:00Z", [
      task({ scheduledWeekdays: [1, 2, 3, 4, 5] }),
    ]);
    expect(due).toHaveLength(0);
  });

  it("warns ahead of a one-off task and then marks it overdue", () => {
    const oneOff = task({
      type: "ONE_OFF",
      frequency: null,
      reminderTime: "10:00",
      startDate: dateKeyToDbDate("2026-07-02"),
    });

    const tooEarly = collect("2026-07-02T05:00:00Z", [oneOff]);
    expect(tooEarly).toHaveLength(0);

    const upcoming = collect("2026-07-02T06:30:00Z", [oneOff]);
    expect(upcoming.map((c) => c.type)).toEqual(["UPCOMING"]);
    expect(upcoming[0].slotKey).toBe("2026-07-02");

    const overdue = collect("2026-07-02T09:00:00Z", [oneOff]);
    expect(overdue.map((c) => c.type)).toEqual(["OVERDUE"]);
  });

  it("does not treat projects as time-bound", () => {
    const project = task({ type: "PROJECT", frequency: null, startDate: dateKeyToDbDate("2026-07-02") });
    expect(collect("2026-07-02T09:00:00Z", [project])).toHaveLength(0);
  });

  it("reminds weekly tasks until the week target is reached", () => {
    const weekly = task({ frequency: "WEEKLY", targetCount: 2, scheduledWeekdays: [3] });

    const pending = collect("2026-07-01T07:30:00Z", [weekly], {
      weeklyProgress: [{ taskId: "t1", weekStart: "2026-06-29", achievedCount: 1 }],
    });
    expect(pending.map((c) => c.type)).toEqual(["WEEKLY"]);

    const done = collect("2026-07-01T07:30:00Z", [weekly], {
      weeklyProgress: [{ taskId: "t1", weekStart: "2026-06-29", achievedCount: 2 }],
    });
    expect(done).toHaveLength(0);
  });

  it("warns about an abandoned daily task in inactivity buckets", () => {
    const abandoned = task({ startDate: dateKeyToDbDate("2026-06-29") });
    const first = collect("2026-07-01T07:00:00Z", [abandoned]);
    expect(first.map((c) => c.type)).toContain("INACTIVITY");
    expect(first.find((c) => c.type === "INACTIVITY")?.slotKey).toBe("b1");

    const longer = task({ startDate: dateKeyToDbDate("2026-06-26") });
    const second = collect("2026-07-01T07:00:00Z", [longer]);
    expect(second.find((c) => c.type === "INACTIVITY")?.slotKey).toBe("b2");
  });

  it("respects the type toggles", () => {
    const result = collect("2026-07-01T07:00:00Z", [task()], {
      completions: notAbandoned,
      preferences: { dailyDue: false },
    });
    expect(result).toHaveLength(0);
  });

  it("sends one digest at 20:00 local time with the pending titles", () => {
    const oneOff = task({
      type: "ONE_OFF",
      frequency: null,
      reminderTime: "10:00",
      startDate: dateKeyToDbDate("2026-07-02"),
    });

    const morning = collect("2026-07-02T09:00:00Z", [oneOff]);
    expect(morning.map((c) => c.type)).not.toContain("OVERDUE_DIGEST");

    const evening = collect("2026-07-02T18:05:00Z", [oneOff]);
    const digest = evening.find((c) => c.type === "OVERDUE_DIGEST");
    expect(digest?.slotKey).toBe("2026-07-02");
    expect(digest?.body).toContain("Leer");
  });
});
