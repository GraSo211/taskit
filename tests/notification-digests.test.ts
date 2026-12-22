import { describe, expect, it } from "vitest";

import { buildWeeklySummary, collectPaymentCandidates, paymentNoticeMonths, paymentOccurrences, type PaymentRecord } from "@/lib/notification-digests";
import type { NotifiableTask } from "@/lib/notification-logic";
import { dateKeyToDbDate } from "@/lib/task-time";

const TZ = "America/Argentina/Buenos_Aires"; // UTC-3
const payment = (overrides: Partial<PaymentRecord> = {}): PaymentRecord => ({
  id: "p1", title: "Internet", kind: "MONTHLY", amount: 1000, dueDay: 1, startMonth: "2026-01", installmentsTotal: null, months: [], ...overrides,
});
const notices = (now: string, payments: PaymentRecord[]) => {
  const date = new Date(now);
  return collectPaymentCandidates(date, paymentOccurrences(payments, paymentNoticeMonths(date)));
};

describe("payment notices", () => {
  it("announces on the last day of the month what is due on the 1st", () => {
    const [notice] = notices("2026-12-31T13:00:00Z", [payment()]);
    expect(notice).toMatchObject({ title: "Mañana vence Internet", slotKey: "2027-01-01:eve", taskId: "" });
  });

  it("waits until 10:00 in the morning", () => {
    expect(notices("2026-12-31T12:59:00Z", [payment()])).toEqual([]);
  });

  it("groups payments with the same date and uses the month's own amount", () => {
    const [notice] = notices("2026-12-10T14:00:00Z", [
      payment({ dueDay: 10, months: [{ monthKey: "2026-12", amount: 1500, paidAt: null }] }),
      payment({ id: "p2", title: "Luz", dueDay: 10, amount: 500 }),
      payment({ id: "p3", title: "Gas", dueDay: 10, months: [{ monthKey: "2026-12", amount: null, paidAt: new Date() }] }),
    ]);
    expect(notice.title).toBe("Hoy vencen 2 pagos");
    expect(notice.payments?.map((item) => item.id)).toEqual(["p1", "p2"]);
    expect(notice.body).toMatch(/1\.500[\s\S]*Total: .*2\.000/);
  });

  it("reports an overdue payment under one key across the month boundary", () => {
    const late = payment({ dueDay: 31 });
    expect(notices("2027-01-01T14:00:00Z", [late]).map((c) => c.slotKey)).toEqual(["2026-12-31:late"]);
    expect(notices("2027-01-03T14:00:00Z", [late]).map((c) => c.slotKey)).toEqual(["2026-12-31:late"]);
    expect(notices("2027-01-04T14:00:00Z", [late])).toEqual([]);
  });

  it("ignores payments without a due day", () => {
    expect(notices("2026-12-31T14:00:00Z", [payment({ dueDay: null })])).toEqual([]);
  });
});

describe("weekly summary", () => {
  const routine: NotifiableTask = {
    id: "r1", title: "Leer", type: "ROUTINE", frequency: "DAILY", targetCount: 1, scheduledWeekdays: [], reminderTime: null,
    timezone: TZ, startDate: dateKeyToDbDate("2026-01-01"), isActive: true,
  };
  const summary = (now: string, tasks: NotifiableTask[], payments: PaymentRecord[] = []) => {
    const date = new Date(now);
    return buildWeeklySummary({
      now: date, timezone: TZ, tasks, weeklyProgress: [],
      completions: [{ taskId: "r1", dateKey: "2026-12-21", count: 1 }, { taskId: "q1", dateKey: "2026-12-26", count: 1 }],
      payments: paymentOccurrences(payments, paymentNoticeMonths(date)),
    });
  };
  const SUNDAY = "2026-12-27T22:30:00Z"; // 19:30 local

  it("sums up routines without reminder, quick tasks and next week's payments", () => {
    const quick: NotifiableTask = { ...routine, id: "q1", title: "Pan", type: "ONE_OFF", frequency: null, startDate: dateKeyToDbDate("2026-12-26") };
    const result = summary(SUNDAY, [routine, quick], [payment({ dueDay: 2 }), payment({ id: "p2", dueDay: null })]);
    expect(result?.slotKey).toBe("2026-12-21");
    // Sunday is still open, so it counts six days.
    expect(result?.body).toContain("Rutinas: 1 de 6.");
    expect(result?.body).toContain("Tareas rápidas: 1 hecha.");
    expect(result?.body).toContain("Se atascó: «Leer» (1 de 6).");
    expect(result?.body).toContain("Internet el 2/1");
    expect(result?.body).toContain("sin día de vencimiento: 1");
  });

  it("only goes out on Sunday evening and with something to say", () => {
    expect(summary("2026-12-27T21:00:00Z", [routine])).toBeNull();
    expect(summary("2026-12-28T22:30:00Z", [routine])).toBeNull();
    expect(summary(SUNDAY, [])).toBeNull();
  });
});
