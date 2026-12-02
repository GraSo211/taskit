import { describe, expect, it } from "vitest";

import {
  addMonths,
  currentMonthKey,
  dueDateKeyForMonth,
  installmentNumberForMonth,
  isPaymentOverdue,
  isValidMonthKey,
  monthKeyFromDateKey,
  monthLabel,
  monthsElapsed,
  paymentOccursInMonth,
  sortPaymentItems,
  summarizePayments,
  todayKeyFor,
} from "../src/lib/payment-logic";
import type { PaymentMonthItem } from "../src/lib/payment-types";

function item(overrides: Partial<PaymentMonthItem>): PaymentMonthItem {
  return {
    id: "p1",
    title: "Pago",
    categoryId: "c1",
    categoryName: "Otros",
    kind: "MONTHLY",
    amount: 1000,
    dueDay: null,
    dueDateKey: null,
    paid: false,
    paidAt: null,
    note: null,
    installmentsTotal: null,
    installmentNumber: null,
    overdue: false,
    ...overrides,
  };
}

describe("month keys", () => {
  it("validates strict YYYY-MM keys", () => {
    expect(isValidMonthKey("2026-11")).toBe(true);
    expect(isValidMonthKey("2026-01")).toBe(true);
    expect(isValidMonthKey("2026-13")).toBe(false);
    expect(isValidMonthKey("2026-1")).toBe(false);
    expect(isValidMonthKey("26-11")).toBe(false);
    expect(isValidMonthKey("")).toBe(false);
    expect(isValidMonthKey(202611)).toBe(false);
  });

  it("derives the month from a date key", () => {
    expect(monthKeyFromDateKey("2026-11-30")).toBe("2026-11");
  });

  it("adds months across year boundaries", () => {
    expect(addMonths("2026-11", 3)).toBe("2027-02");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2025-12", 24)).toBe("2027-12");
  });

  it("counts elapsed months in both directions", () => {
    expect(monthsElapsed("2026-01", "2026-01")).toBe(0);
    expect(monthsElapsed("2026-01", "2026-04")).toBe(3);
    expect(monthsElapsed("2026-01", "2027-02")).toBe(13);
    expect(monthsElapsed("2026-04", "2026-01")).toBe(-3);
  });

  it("uses Buenos Aires dates for the current month", () => {
    const date = new Date("2026-11-30T12:00:00.000Z");
    expect(todayKeyFor(date)).toBe("2026-11-30");
    expect(currentMonthKey(date)).toBe("2026-11");
  });

  it("labels a month in Spanish", () => {
    expect(monthLabel("2026-11")).toBe("noviembre de 2026");
  });
});

describe("payment occurrences", () => {
  const monthly = { startMonth: "2026-09", kind: "MONTHLY", installmentsTotal: null };
  const installments = { startMonth: "2026-01", kind: "INSTALLMENTS", installmentsTotal: 3 };
  const oneTime = { startMonth: "2026-05", kind: "ONE_TIME", installmentsTotal: null };

  it("applies MONTHLY from the start month onwards", () => {
    expect(paymentOccursInMonth(monthly, "2026-08")).toBe(false);
    expect(paymentOccursInMonth(monthly, "2026-09")).toBe(true);
    expect(paymentOccursInMonth(monthly, "2027-03")).toBe(true);
  });

  it("limits INSTALLMENTS to the installment window", () => {
    expect(paymentOccursInMonth(installments, "2025-12")).toBe(false);
    expect(paymentOccursInMonth(installments, "2026-01")).toBe(true);
    expect(paymentOccursInMonth(installments, "2026-03")).toBe(true);
    expect(paymentOccursInMonth(installments, "2026-04")).toBe(false);
  });

  it("keeps ONE_TIME payments in a single month", () => {
    expect(paymentOccursInMonth(oneTime, "2026-04")).toBe(false);
    expect(paymentOccursInMonth(oneTime, "2026-05")).toBe(true);
    expect(paymentOccursInMonth(oneTime, "2026-06")).toBe(false);
  });

  it("numbers installments from one", () => {
    expect(installmentNumberForMonth(installments, "2026-01")).toBe(1);
    expect(installmentNumberForMonth(installments, "2026-03")).toBe(3);
    expect(installmentNumberForMonth(installments, "2026-04")).toBe(null);
    expect(installmentNumberForMonth(monthly, "2026-01")).toBe(null);
  });
});

describe("due dates and overdue", () => {
  it("clamps the due day to the last day of the month", () => {
    expect(dueDateKeyForMonth("2026-02", 31)).toBe("2026-02-28");
    expect(dueDateKeyForMonth("2028-02", 31)).toBe("2028-02-29");
    expect(dueDateKeyForMonth("2026-04", 31)).toBe("2026-04-30");
    expect(dueDateKeyForMonth("2026-11", 10)).toBe("2026-11-10");
    expect(dueDateKeyForMonth("2026-11", null)).toBe(null);
  });

  it("flags only unpaid, past-due payments", () => {
    expect(isPaymentOverdue({ paid: true, dueDateKey: "2026-11-01" }, "2026-11-30")).toBe(false);
    expect(isPaymentOverdue({ paid: false, dueDateKey: "2026-11-01" }, "2026-11-30")).toBe(true);
    expect(isPaymentOverdue({ paid: false, dueDateKey: "2026-11-30" }, "2026-11-30")).toBe(false);
    expect(isPaymentOverdue({ paid: false, dueDateKey: null }, "2026-11-30")).toBe(false);
  });
});

describe("sorting and summaries", () => {
  it("sorts by due date with missing dates last and title tie-breaks", () => {
    const sorted = sortPaymentItems([
      item({ id: "a", title: "Zeta", dueDateKey: null }),
      item({ id: "b", title: "Alfa", dueDateKey: null }),
      item({ id: "c", title: "Tarde", dueDateKey: "2026-11-20" }),
      item({ id: "d", title: "Temprano", dueDateKey: "2026-11-05" }),
      item({ id: "e", title: "Beta", dueDateKey: "2026-11-05" }),
    ]);

    expect(sorted.map((entry) => entry.id)).toEqual(["e", "d", "c", "b", "a"]);
  });

  it("summarizes totals per category ordered by total", () => {
    const summary = summarizePayments([
      item({ id: "1", categoryId: "mascotas", categoryName: "Mascotas", amount: 70000, paid: true }),
      item({ id: "2", categoryId: "mascotas", categoryName: "Mascotas", amount: 30000, paid: false }),
      item({ id: "3", categoryId: "servicios", categoryName: "Servicios", amount: 50000, paid: false }),
    ]);

    expect(summary).toMatchObject({
      total: 150000,
      paidTotal: 70000,
      pendingTotal: 80000,
      totalCount: 3,
      paidCount: 1,
    });
    expect(summary.byCategory).toEqual([
      { categoryId: "mascotas", name: "Mascotas", total: 100000, paid: 70000 },
      { categoryId: "servicios", name: "Servicios", total: 50000, paid: 0 },
    ]);
  });
});
