-- AlterTable
ALTER TABLE "NotificationLog" ADD COLUMN     "trokoPending" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "TrokoDevice" (
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT,
    "code" TEXT,
    "codeExpiresAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrokoDevice_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrokoDevice_tokenHash_key" ON "TrokoDevice"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "TrokoDevice_code_key" ON "TrokoDevice"("code");

-- AddForeignKey
ALTER TABLE "TrokoDevice" ADD CONSTRAINT "TrokoDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

