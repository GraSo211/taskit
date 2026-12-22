import { localDateKey } from "@/lib/task-time";
import type { PaymentMonthItem, PaymentMonthSummary } from "@/lib/payment-types";

export const PAYMENTS_TIMEZONE = "America/Argentina/Buenos_Aires";

export function formatARS(amount: number): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);
}

const MONTH_KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isValidMonthKey(value: unknown): value is string {
  return typeof value === "string" && MONTH_KEY_PATTERN.test(value);
}

function monthIndex(monthKey: string): number {
  const [year, month] = monthKey.split("-").map(Number);
  return year * 12 + (month - 1);
}

function monthKeyFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12 + 12) % 12;
  return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}`;
}

export function monthKeyFromDateKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function addMonths(monthKey: string, amount: number): string {
  if (!isValidMonthKey(monthKey)) throw new Error("Month must use YYYY-MM");
  if (!Number.isInteger(amount)) throw new Error("Months must be an integer");
  return monthKeyFromIndex(monthIndex(monthKey) + amount);
}

export function monthLabel(monthKey: string): string {
  if (!isValidMonthKey(monthKey)) throw new Error("Month must use YYYY-MM");
  const [year, month] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function todayKeyFor(date = new Date()): string {
  return localDateKey(date, PAYMENTS_TIMEZONE);
}

export function currentMonthKey(date = new Date()): string {
  return monthKeyFromDateKey(todayKeyFor(date));
}

export function monthsElapsed(startMonth: string, monthKey: string): number {
  return monthIndex(monthKey) - monthIndex(startMonth);
}

type PaymentOccurrence = {
  startMonth: string;
  kind: string;
  installmentsTotal: number | null;
};

export function paymentOccursInMonth(payment: PaymentOccurrence, monthKey: string): boolean {
  const offset = monthsElapsed(payment.startMonth, monthKey);
  if (payment.kind === "INSTALLMENTS") {
    const total = payment.installmentsTotal ?? 0;
    return offset >= 0 && offset < total;
  }
  if (payment.kind === "ONE_TIME") return offset === 0;
  return offset >= 0;
}

export function installmentNumberForMonth(
  payment: PaymentOccurrence,
  monthKey: string,
): number | null {
  if (payment.kind !== "INSTALLMENTS") return null;
  if (!paymentOccursInMonth(payment, monthKey)) return null;
  return monthsElapsed(payment.startMonth, monthKey) + 1;
}

export function dueDateKeyForMonth(monthKey: string, dueDay: number | null): string | null {
  if (dueDay == null) return null;
  if (!isValidMonthKey(monthKey)) throw new Error("Month must use YYYY-MM");
  const [year, month] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(dueDay, lastDay);
  return `${monthKey}-${String(day).padStart(2, "0")}`;
}

export function isPaymentOverdue(
  payment: { paid: boolean; dueDateKey: string | null },
  todayKey: string,
): boolean {
  if (payment.paid || payment.dueDateKey === null) return false;
  return payment.dueDateKey < todayKey;
}

function compareDueDate(left: string | null, right: string | null): number {
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return left < right ? -1 : 1;
}

export function sortPaymentItems(items: PaymentMonthItem[]): PaymentMonthItem[] {
  return [...items].sort(
    (left, right) =>
      compareDueDate(left.dueDateKey, right.dueDateKey) ||
      left.title.localeCompare(right.title, "es"),
  );
}

export function summarizePayments(items: PaymentMonthItem[]): PaymentMonthSummary {
  let total = 0;
  let paidTotal = 0;
  const categoryTotals = new Map<string, { name: string; total: number; paid: number }>();

  for (const item of items) {
    total += item.amount;
    if (item.paid) paidTotal += item.amount;
    const category = categoryTotals.get(item.categoryId) ?? {
      name: item.categoryName,
      total: 0,
      paid: 0,
    };
    category.total += item.amount;
    if (item.paid) category.paid += item.amount;
    categoryTotals.set(item.categoryId, category);
  }

  return {
    total,
    paidTotal,
    pendingTotal: total - paidTotal,
    totalCount: items.length,
    paidCount: items.filter((item) => item.paid).length,
    byCategory: [...categoryTotals.entries()]
      .map(([categoryId, category]) => ({
        categoryId,
        name: category.name,
        total: category.total,
        paid: category.paid,
      }))
      .sort((left, right) => right.total - left.total),
  };
}
