-- Recurring expenses, installments and one-off payments, with a per-month override row.
CREATE TYPE "PaymentKind" AS ENUM ('MONTHLY', 'INSTALLMENTS', 'ONE_TIME');

CREATE TABLE "PaymentCategory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentCategory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "kind" "PaymentKind" NOT NULL DEFAULT 'MONTHLY',
    "amount" INTEGER NOT NULL,
    "dueDay" INTEGER,
    "startMonth" VARCHAR(7) NOT NULL,
    "installmentsTotal" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PaymentMonth" (
    "paymentId" TEXT NOT NULL,
    "monthKey" VARCHAR(7) NOT NULL,
    "amount" INTEGER,
    "note" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentMonth_pkey" PRIMARY KEY ("paymentId", "monthKey")
);

CREATE UNIQUE INDEX "PaymentCategory_userId_name_key" ON "PaymentCategory"("userId", "name");
CREATE INDEX "PaymentCategory_userId_position_idx" ON "PaymentCategory"("userId", "position");
CREATE INDEX "Payment_userId_active_idx" ON "Payment"("userId", "active");
CREATE INDEX "Payment_userId_categoryId_idx" ON "Payment"("userId", "categoryId");

ALTER TABLE "PaymentCategory"
ADD CONSTRAINT "PaymentCategory_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_categoryId_fkey"
FOREIGN KEY ("categoryId") REFERENCES "PaymentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentMonth"
ADD CONSTRAINT "PaymentMonth_paymentId_fkey"
FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_dueDay_range_check"
CHECK ("dueDay" IS NULL OR ("dueDay" >= 1 AND "dueDay" <= 31));

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_amount_non_negative_check"
CHECK ("amount" >= 0);

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_startMonth_format_check"
CHECK ("startMonth" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_kind_installments_consistency_check"
CHECK (
    (
        "kind" = 'INSTALLMENTS'
        AND "installmentsTotal" IS NOT NULL
        AND "installmentsTotal" >= 1
    )
    OR (
        "kind" <> 'INSTALLMENTS'
        AND "installmentsTotal" IS NULL
    )
);

ALTER TABLE "PaymentMonth"
ADD CONSTRAINT "PaymentMonth_monthKey_format_check"
CHECK ("monthKey" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

ALTER TABLE "PaymentMonth"
ADD CONSTRAINT "PaymentMonth_amount_non_negative_check"
CHECK ("amount" IS NULL OR "amount" >= 0);
