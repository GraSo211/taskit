import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  preferences: vi.fn(), tasks: vi.fn(), link: vi.fn(), troko: vi.fn(), logs: vi.fn(),
  logCreate: vi.fn(), logUpdate: vi.fn(), logDelete: vi.fn(), send: vi.fn(), payments: vi.fn(),
}));

vi.mock("@/lib/telegram", () => ({ sendTelegramMessage: mocks.send }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    notificationPreference: { findMany: mocks.preferences },
    task: { findMany: mocks.tasks },
    telegramLink: { findUnique: mocks.link },
    trokoDevice: { findUnique: mocks.troko },
    taskCompletion: { findMany: async () => [] },
    weeklyTaskProgress: { findMany: async () => [] },
    eventDayMark: { findMany: async () => [] },
    payment: { findMany: mocks.payments },
    notificationLog: {
      findMany: mocks.logs, create: mocks.logCreate, update: mocks.logUpdate, delete: mocks.logDelete,
    },
  },
}));

const { runNotificationTick } = await import("@/lib/notification-worker");
const { GET } = await import("@/app/api/cron/notify/route");

// A Wednesday, so there is no weekly summary, and before the 20:00 digest.
const NOW = new Date("2026-12-23T12:00:00Z");

const preference = {
  userId: "u1", timezone: "UTC", pushEnabled: false, telegramEnabled: true,
  dailyDue: true, upcoming: true, overdue: true, weekly: true, inactivity: false, payments: true, weeklySummary: true,
  leadMinutes: 120, quietStart: "23:00", quietEnd: "07:00", maxPerDay: 5, inactivityDays: 3,
};
const task = {
  id: "t1", title: "Secreto", type: "ROUTINE", frequency: "DAILY", targetCount: 1, scheduledWeekdays: [],
  reminderTime: "08:00", timezone: "UTC", startDate: new Date("2026-12-23T00:00:00Z"), isActive: true, undated: false,
  eventMode: null, eventDuration: null, eventFailurePolicy: null,
};
const sentLog = {
  id: "l1", type: "DAILY_DUE", taskId: "t1", slotKey: "2026-12-23", snoozedUntil: null as Date | null,
  sentAt: new Date("2026-12-23T08:00:00Z"),
};
const NONE = { alreadySent: 0, snoozed: 0, dailyCap: 0, quietHours: 0, concurrentTick: 0, noChannel: 0 };

let info: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.restoreAllMocks();
  info = vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.preferences.mockReset().mockResolvedValue([preference]);
  mocks.tasks.mockReset().mockResolvedValue([task]);
  mocks.link.mockReset().mockResolvedValue({ chatId: "7" });
  mocks.troko.mockReset().mockResolvedValue(null);
  mocks.logs.mockReset().mockResolvedValue([]);
  mocks.logCreate.mockReset().mockResolvedValue({ id: "l1" });
  mocks.logUpdate.mockReset().mockResolvedValue({ id: "l1" });
  mocks.logDelete.mockReset().mockResolvedValue({});
  mocks.payments.mockReset().mockResolvedValue([]);
  mocks.send.mockReset().mockResolvedValue(true);
});

describe("runNotificationTick", () => {
  it("sends a due notice", async () => {
    expect(await runNotificationTick(NOW)).toMatchObject({ candidates: 1, sent: 1, skipped: 0, skippedBy: NONE, errors: 0 });
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["alreadySent", () => mocks.logs.mockResolvedValue([sentLog])],
    ["snoozed", () => mocks.logs.mockResolvedValue([{ ...sentLog, snoozedUntil: new Date("2026-12-23T13:00:00Z") }])],
    ["dailyCap", () => {
      mocks.preferences.mockResolvedValue([{ ...preference, maxPerDay: 1 }]);
      mocks.logs.mockResolvedValue([{ ...sentLog, taskId: "other" }]);
    }],
    ["quietHours", () => mocks.preferences.mockResolvedValue([{ ...preference, quietStart: "11:00", quietEnd: "13:00" }])],
    ["concurrentTick", () => mocks.logCreate.mockRejectedValue({ code: "P2002" })],
  ] as const)("reports %s and logs it without the title", async (reason, arrange) => {
    arrange();
    expect(await runNotificationTick(NOW)).toMatchObject({ sent: 0, skipped: 1, skippedBy: { ...NONE, [reason]: 1 }, errors: 0 });
    expect(mocks.send).not.toHaveBeenCalled();
    const logged = JSON.stringify(info.mock.calls);
    expect(logged).toContain(reason);
    expect(logged).toContain("t1");
    expect(logged).not.toContain("Secreto");
  });

  it("counts a database failure as an error, not as a skip", async () => {
    mocks.logCreate.mockRejectedValue(new Error("connection lost"));
    expect(await runNotificationTick(NOW)).toMatchObject({ sent: 0, skipped: 0, errors: 1 });
  });

  it("counts users without a linked channel", async () => {
    mocks.link.mockResolvedValue(null);
    expect(await runNotificationTick(NOW)).toMatchObject({ users: 1, usersWithoutChannel: 1, candidates: 0 });
  });

  describe("with Troko as the only channel", () => {
    const seen = (minutes: number, now = NOW) => ({ tokenHash: "h", lastSeenAt: new Date(now.getTime() - minutes * 60_000) });
    beforeEach(() => mocks.link.mockResolvedValue(null));

    it("leaves the notice waiting for Troko", async () => {
      mocks.troko.mockResolvedValue(seen(3));
      expect(await runNotificationTick(NOW)).toMatchObject({ sent: 1, errors: 0 });
      expect(mocks.logUpdate).toHaveBeenCalledWith({ where: { id: "l1" }, data: { channels: "TROKO", trokoPending: true } });
    });

    it("keeps the notice due while Troko is off", async () => {
      mocks.troko.mockResolvedValue(seen(30));
      expect(await runNotificationTick(NOW)).toMatchObject({ usersWithoutChannel: 1, sent: 0 });
      expect(mocks.logCreate).not.toHaveBeenCalled();
    });

    it("never sends it payments", async () => {
      const later = new Date("2026-12-23T15:00:00Z");
      mocks.troko.mockResolvedValue(seen(3, later));
      mocks.tasks.mockResolvedValue([]);
      mocks.payments.mockResolvedValue([{
        id: "p1", title: "Luz", kind: "MONTHLY", amount: 100, dueDay: 23, startMonth: "2026-01", installmentsTotal: null, months: [],
      }]);
      expect(await runNotificationTick(later)).toMatchObject({ candidates: 1, sent: 0, skippedBy: { ...NONE, noChannel: 1 }, errors: 0 });
      expect(mocks.logCreate).not.toHaveBeenCalled();
    });
  });
});

describe("GET /api/cron/notify", () => {
  it("logs which scheduler called, never the secret", async () => {
    vi.stubEnv("CRON_SECRET", "top-secret");
    mocks.preferences.mockResolvedValue([]);
    const response = await GET(new Request("http://localhost/api/cron/notify", {
      headers: { authorization: "Bearer top-secret", "user-agent": "some-cron/1.0" },
    }));
    vi.unstubAllEnvs();
    expect(await response.json()).toMatchObject({ users: 0, skippedBy: NONE });
    const logged = JSON.stringify(info.mock.calls);
    expect(logged).toContain("some-cron/1.0");
    expect(logged).not.toContain("top-secret");
  });
});
