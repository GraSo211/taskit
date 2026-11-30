import { z } from "zod";

import { isValidMonthKey } from "./payment-logic";

export const paymentKindSchema = z.enum(["MONTHLY", "INSTALLMENTS", "ONE_TIME"]);
export const paymentIdSchema = z.string().trim().min(1);

const MAX_AMOUNT = 1_000_000_000;

const monthKeySchema = z
  .string()
  .refine(isValidMonthKey, "Month must use YYYY-MM");

// Keep null (explicit clear) distinct from undefined (leave untouched) while
// still accepting form strings such as "12".
function optionalNullableInt(min: number, max: number) {
  return z.preprocess(
    (value) => (value === "" ? null : value),
    z
      .union([z.null(), z.coerce.number().int().min(min).max(max)])
      .optional(),
  );
}

const paymentFieldsSchema = z.object({
  title: z.string().trim().min(1).max(120),
  note: z.string().trim().max(500).nullish(),
  categoryId: z.string().trim().min(1),
  kind: paymentKindSchema,
  amount: z.coerce.number().int().min(0).max(MAX_AMOUNT),
  dueDay: optionalNullableInt(1, 31),
  startMonth: monthKeySchema,
  installmentsTotal: optionalNullableInt(1, 600),
});

type PaymentFields = z.infer<typeof paymentFieldsSchema>;

function refineInstallments(payment: PaymentFields, context: z.RefinementCtx) {
  if (payment.kind === "INSTALLMENTS") {
    if (payment.installmentsTotal == null) {
      context.addIssue({
        code: "custom",
        path: ["installmentsTotal"],
        message: "installmentsTotal is required for INSTALLMENTS payments",
      });
    }
    return;
  }

  if (payment.installmentsTotal != null) {
    context.addIssue({
      code: "custom",
      path: ["installmentsTotal"],
      message: "installmentsTotal must be null for non-INSTALLMENTS payments",
    });
  }
}

export const createPaymentSchema = paymentFieldsSchema.superRefine(refineInstallments);

export const updatePaymentSchema = paymentFieldsSchema
  .extend({ paymentId: paymentIdSchema })
  .superRefine(refineInstallments);

export const setPaymentMonthSchema = z
  .object({
    paymentId: paymentIdSchema,
    monthKey: monthKeySchema,
    paid: z.boolean().optional(),
    note: z.string().trim().max(500).nullish().optional(),
    amount: optionalNullableInt(0, MAX_AMOUNT),
  })
  .superRefine((data, context) => {
    if (data.paid === undefined && data.note === undefined && data.amount === undefined) {
      context.addIssue({
        code: "custom",
        message: "At least one of paid, note or amount is required",
      });
    }
  });

export const setPaymentActiveSchema = z.object({
  paymentId: paymentIdSchema,
  active: z.boolean(),
});

export const paymentCategorySchema = z.object({
  name: z.string().trim().min(1).max(60),
});

export type CreatePaymentInput = z.input<typeof createPaymentSchema>;
export type UpdatePaymentInput = z.input<typeof updatePaymentSchema>;
export type SetPaymentMonthInput = z.input<typeof setPaymentMonthSchema>;
