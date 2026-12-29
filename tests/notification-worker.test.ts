import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/lib/notification-logic";
import { dateKeyToDbDate } from "@/lib/task-time";

type LogRow = {
  id: string; type: string; taskId: string; slotKey: string;
  title: string; sentAt: Date; snoozedUntil: Date | null;
};

const mocks = vi.hoisted(() => ({
  preferences: vi.fn(), tasks: vi.fn(), logs: vi.fn(), logCreate: vi.fn(), send: vi.fn(),
}));

vi.mock("@/lib/telegram", () => ({ sendTelegramMessage: mocks.send }));
vi.mock("@/lib/prisma", () => {
  const empty = { findMany: async () => [] };
  return {
    prisma: {
      notificationPreference: { findMany: mocks.preferences },
      task: { findMany: mocks.tasks },
      telegramLink: { findUnique: async () => ({ chatId: "7" }) },
      trokoDevice: { findUnique: async () => null },
      taskCompletion: empty,
      weeklyTaskProgress: empty,
      eventDayMark: empty,
      payment: empty,
      notificationLog: { findMany: mocks.logs, create: mocks.logCreate, update: async () => ({}) },
    },
  };
});

const { runNotificationTick } = await import("@/lib/notification-worker");

// A Wednesday, so the weekly summary is not due.
const DAY = "2026-07-01";
const at = (time: string) => new Date(`${DAY}T${time}:00Z`);

let logs: LogRow[];
let now: Date;

async function tick(time: string) {
  now = at(time);
  const before = logs.length;
  const result = await runNotificationTick(now);
  return { result, sent: logs.slice(before).map((log) => log.type) };
}

function setup(preferences: Partial<typeof DEFAULT_NOTIFICATION_PREFERENCES> = {}) {
  mocks.preferences.mockResolvedValue([{
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...preferences,
    userId: "u1",
    pushEnabled: false,
    telegramEnabled: true,
  }]);
}

beforeEach(() => {
  vi.clearAllMocks();
  logs = [];
  setup();
  mocks.send.mockResolvedValue(true);
  mocks.logs.mockImplementation(async () => [...logs]);
  mocks.logCreate.mockImplementation(async ({ data }: { data: Omit<LogRow, "id" | "sentAt" | "snoozedUntil"> }) => {
    const row = { ...data, id: `l${logs.length + 1}`, sentAt: now, snoozedUntil: null };
    logs.push(row);
    return { id: row.id };
  });
  // Seven routines due today: two more than the default cap of five.
  mocks.tasks.mockResolvedValue(Array.from({ length: 7 }, (_, index) => ({
    id: `t${index + 1}`,
    title: `Rutina ${index + 1}`,
    type: "ROUTINE",
    frequency: "DAILY",
    targetCount: 1,
    scheduledWeekdays: [],
    reminderTime: "08:00",
    timezone: "UTC",
    startDate: dateKeyToDbDate(DAY),
    isActive: true,
    undated: false,
    eventMode: null,
    eventDuration: null,
    eventFailurePolicy: null,
  })));
});

describe("daily cap and the 20:00 digest", () => {
  it("sends the digest, once, on a day that already reached the cap", async () => {
    expect((await tick("09:00")).sent).toEqual(Array(5).fill("DAILY_DUE"));

    const evening = await tick("20:00");
    expect(evening.sent).toEqual(["OVERDUE_DIGEST"]);
    expect(mocks.send).toHaveBeenLastCalledWith("7", expect.stringContaining("Pendientes de hoy (7)"), []);

    expect((await tick("20:10")).sent).toEqual([]);
  });

  it("sends the digest when the cap is reached in the same tick", async () => {
    expect((await tick("20:00")).sent).toEqual([...Array(5).fill("DAILY_DUE"), "OVERDUE_DIGEST"]);
  });

  it("keeps the digest silent during quiet hours", async () => {
    setup({ quietStart: "19:00" });
    await tick("09:00");
    expect((await tick("20:00")).sent).toEqual([]);
  });
});
