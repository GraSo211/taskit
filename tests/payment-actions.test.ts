import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findPayment: vi.fn(), createPayment: vi.fn(), updatePayment: vi.fn(), findCategory: vi.fn(),
  findMonth: vi.fn(), upsertMonth: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/dal", () => ({ ensurePaymentCategories: vi.fn(), requireCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    payment: { findFirst: mocks.findPayment, create: mocks.createPayment, update: mocks.updatePayment },
    paymentCategory: { findFirst: mocks.findCategory },
    paymentMonth: { findUnique: mocks.findMonth, upsert: mocks.upsertMonth },
  },
}));
const { createPayment, setPaymentActive, setPaymentMonth, updatePayment } = await import("../src/app/actions/payments");

const payment = { id: "p1", userId: "u1", kind: "INSTALLMENTS", amount: 1000, startMonth: "2026-10", installmentsTotal: 3, active: true };
const input = { title: "Heladera", categoryId: "c1", kind: "INSTALLMENTS", amount: 1000, startMonth: "2026-10", installmentsTotal: 3 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findPayment.mockResolvedValue(payment);
  mocks.findCategory.mockResolvedValue({ id: "c1", userId: "u1" });
  mocks.createPayment.mockResolvedValue({ id: "p1" });
  mocks.findMonth.mockResolvedValue(null);
  mocks.upsertMonth.mockImplementation(async ({ create }) => ({ paidAt: null, amount: null, note: null, ...create }));
});

describe("ownership", () => {
  it("looks for the payment and the category among those of the user", async () => {
    await updatePayment({ ...input, paymentId: "p1" });
    expect(mocks.findPayment).toHaveBeenCalledWith({ where: { id: "p1", userId: "u1" } });
    expect(mocks.findCategory).toHaveBeenCalledWith({ where: { id: "c1", userId: "u1" } });
  });

  it("changes nothing that belongs to somebody else", async () => {
    mocks.findPayment.mockResolvedValue(null);
    await expect(updatePayment({ ...input, paymentId: "p1" })).rejects.toThrow("Payment not found");
    await expect(setPaymentActive("p1", false)).rejects.toThrow("Payment not found");
    await expect(setPaymentMonth({ paymentId: "p1", monthKey: "2026-10", paid: true })).rejects.toThrow("Payment not found");
    mocks.findCategory.mockResolvedValue(null);
    await expect(createPayment(input)).rejects.toThrow("category not found");
    expect(mocks.updatePayment).not.toHaveBeenCalled();
    expect(mocks.upsertMonth).not.toHaveBeenCalled();
    expect(mocks.createPayment).not.toHaveBeenCalled();
  });
});

describe("a payment in a month", () => {
  it("keeps the amount it was paid at, so a later price does not rewrite the past", async () => {
    const result = await setPaymentMonth({ paymentId: "p1", monthKey: "2026-11", paid: true });
    expect(result).toEqual({ paid: true, amount: 1000, note: null });
    expect(mocks.upsertMonth.mock.calls[0][0].create).toMatchObject({ paymentId: "p1", monthKey: "2026-11", amount: 1000 });
  });

  it("respects an amount written by hand", async () => {
    mocks.findMonth.mockResolvedValue({ amount: 1250, paidAt: null });
    await setPaymentMonth({ paymentId: "p1", monthKey: "2026-11", paid: true });
    expect(mocks.upsertMonth.mock.calls[0][0].update).not.toHaveProperty("amount");
  });

  it("does not move the date of something already paid", async () => {
    const paidAt = new Date("2026-11-03T10:00:00Z");
    mocks.findMonth.mockResolvedValue({ amount: 1000, paidAt });
    await setPaymentMonth({ paymentId: "p1", monthKey: "2026-11", paid: true });
    expect(mocks.upsertMonth.mock.calls[0][0].update.paidAt).toBe(paidAt);
  });

  it("can be marked as pending again", async () => {
    mocks.findMonth.mockResolvedValue({ amount: 1000, paidAt: new Date() });
    await setPaymentMonth({ paymentId: "p1", monthKey: "2026-11", paid: false });
    expect(mocks.upsertMonth.mock.calls[0][0].update).toEqual({ paidAt: null });
  });

  it("refuses the months before the first installment and after the last", async () => {
    await expect(setPaymentMonth({ paymentId: "p1", monthKey: "2026-09", paid: true })).rejects.toThrow("does not occur");
    await expect(setPaymentMonth({ paymentId: "p1", monthKey: "2027-01", paid: true })).rejects.toThrow("does not occur");
    expect(mocks.upsertMonth).not.toHaveBeenCalled();
  });
});
