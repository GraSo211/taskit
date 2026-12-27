"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { ensurePaymentCategories, requireCurrentUser } from "@/lib/dal";
import { currentMonthKey, paymentOccursInMonth } from "@/lib/payment-logic";
import { ODS_PAYMENTS } from "@/lib/payment-seed";
import {
  createPaymentSchema,
  paymentCategorySchema,
  setPaymentActiveSchema,
  setPaymentMonthSchema,
  updatePaymentSchema,
} from "@/lib/payment-validation";
import { prisma } from "@/lib/prisma";

function revalidatePayments() {
  revalidatePath("/pagos");
  revalidatePath("/pagos/administracion");
  revalidatePath("/");
  revalidatePath("/calendar");
}

async function assertOwnedCategory(categoryId: string, userId: string) {
  const category = await prisma.paymentCategory.findFirst({
    where: { id: categoryId, userId },
  });
  if (!category) throw new Error("Payment category not found");
  return category;
}

async function assertOwnedPayment(paymentId: string, userId: string) {
  const payment = await prisma.payment.findFirst({ where: { id: paymentId, userId } });
  if (!payment) throw new Error("Payment not found");
  return payment;
}

export async function createPayment(input: unknown) {
  const data = createPaymentSchema.parse(input);
  const user = await requireCurrentUser();
  const category = await assertOwnedCategory(data.categoryId, user.id);

  const payment = await prisma.payment.create({
    data: {
      userId: user.id,
      categoryId: category.id,
      title: data.title,
      note: data.note ?? null,
      kind: data.kind,
      amount: data.amount,
      dueDay: data.dueDay ?? null,
      startMonth: data.startMonth,
      installmentsTotal: data.kind === "INSTALLMENTS" ? data.installmentsTotal ?? null : null,
    },
  });

  revalidatePayments();
  return { id: payment.id };
}

export async function updatePayment(input: unknown) {
  const data = updatePaymentSchema.parse(input);
  const user = await requireCurrentUser();
  const payment = await assertOwnedPayment(data.paymentId, user.id);
  const category = await assertOwnedCategory(data.categoryId, user.id);

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      categoryId: category.id,
      title: data.title,
      note: data.note ?? null,
      kind: data.kind,
      amount: data.amount,
      dueDay: data.dueDay ?? null,
      startMonth: data.startMonth,
      installmentsTotal: data.kind === "INSTALLMENTS" ? data.installmentsTotal ?? null : null,
    },
  });

  revalidatePayments();
  return { id: payment.id };
}

export async function setPaymentActive(paymentId: string, active: boolean) {
  const data = setPaymentActiveSchema.parse({ paymentId, active });
  const user = await requireCurrentUser();
  const payment = await assertOwnedPayment(data.paymentId, user.id);

  await prisma.payment.update({
    where: { id: payment.id },
    data: { active: data.active },
  });

  revalidatePayments();
  return { id: payment.id, active: data.active };
}

export async function setPaymentMonth(input: unknown) {
  const data = setPaymentMonthSchema.parse(input);
  const user = await requireCurrentUser();
  const payment = await assertOwnedPayment(data.paymentId, user.id);
  if (!paymentOccursInMonth(payment, data.monthKey)) {
    throw new Error(`Payment does not occur in ${data.monthKey}`);
  }

  const existing = await prisma.paymentMonth.findUnique({
    where: { paymentId_monthKey: { paymentId: payment.id, monthKey: data.monthKey } },
  });

  const updateData: Prisma.PaymentMonthUncheckedUpdateInput = {};
  const createData: Prisma.PaymentMonthUncheckedCreateInput = {
    paymentId: payment.id,
    monthKey: data.monthKey,
  };

  if (data.paid !== undefined) {
    const paidAt = data.paid ? existing?.paidAt ?? new Date() : null;
    updateData.paidAt = paidAt;
    createData.paidAt = paidAt;
    // Marking paid without an override stores the effective amount for the month.
    if (data.paid && data.amount === undefined && existing?.amount == null) {
      updateData.amount = payment.amount;
      createData.amount = payment.amount;
    }
  }
  if (data.note !== undefined) {
    updateData.note = data.note;
    createData.note = data.note;
  }
  if (data.amount !== undefined) {
    updateData.amount = data.amount;
    createData.amount = data.amount;
  }

  const month = await prisma.paymentMonth.upsert({
    where: { paymentId_monthKey: { paymentId: payment.id, monthKey: data.monthKey } },
    create: createData,
    update: updateData,
  });

  revalidatePayments();
  return { paid: month.paidAt != null, amount: month.amount, note: month.note };
}

export async function createPaymentCategory(input: unknown) {
  const data = paymentCategorySchema.parse(input);
  const user = await requireCurrentUser();

  const duplicate = await prisma.paymentCategory.findFirst({
    where: { userId: user.id, name: { equals: data.name, mode: "insensitive" } },
  });
  if (duplicate) throw new Error("Payment category already exists");

  const position = await prisma.paymentCategory.count({ where: { userId: user.id } });
  const category = await prisma.paymentCategory.create({
    data: { userId: user.id, name: data.name, position },
  });

  revalidatePayments();
  return { id: category.id, name: category.name };
}

export async function importOdsPayments() {
  const user = await requireCurrentUser();
  await ensurePaymentCategories(user.id);

  const categories = await prisma.paymentCategory.findMany({ where: { userId: user.id } });
  const categoryIdByName = new Map(
    categories.map((category) => [category.name.toLocaleLowerCase("es"), category.id]),
  );

  const existingPayments = await prisma.payment.findMany({
    where: { userId: user.id },
    select: { title: true },
  });
  const existingTitles = new Set(
    existingPayments.map((payment) => payment.title.toLocaleLowerCase("es")),
  );

  const startMonth = currentMonthKey();
  const rows = ODS_PAYMENTS.flatMap((payment) => {
    const titleKey = payment.title.toLocaleLowerCase("es");
    if (existingTitles.has(titleKey)) return [];
    const categoryId = categoryIdByName.get(payment.category.toLocaleLowerCase("es"));
    if (!categoryId) return [];
    existingTitles.add(titleKey);
    return [{
      userId: user.id,
      categoryId,
      title: payment.title,
      kind: payment.kind,
      amount: payment.amount,
      startMonth,
      installmentsTotal: payment.kind === "INSTALLMENTS" ? payment.installmentsTotal ?? null : null,
    }];
  });

  if (rows.length > 0) await prisma.payment.createMany({ data: rows });

  revalidatePayments();
  return { created: rows.length };
}
