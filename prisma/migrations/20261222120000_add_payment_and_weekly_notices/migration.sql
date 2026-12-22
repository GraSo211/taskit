-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'PAYMENT_DUE';
ALTER TYPE "NotificationType" ADD VALUE 'WEEKLY_SUMMARY';

-- AlterTable
ALTER TABLE "NotificationPreference" ADD COLUMN "payments" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "weeklySummary" BOOLEAN NOT NULL DEFAULT true;
