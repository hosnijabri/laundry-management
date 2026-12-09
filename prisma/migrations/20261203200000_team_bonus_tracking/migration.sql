-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "trackToken" UUID NOT NULL DEFAULT gen_random_uuid();

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "bonusRules" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "monthlyGoal" DECIMAL(10,3) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "BonusAward" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "points" INTEGER NOT NULL,
    "amount" DECIMAL(10,3) NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "givenById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BonusAward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BonusAward_tenantId_createdAt_idx" ON "BonusAward"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Order_trackToken_key" ON "Order"("trackToken");

-- AddForeignKey
ALTER TABLE "BonusAward" ADD CONSTRAINT "BonusAward_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BonusAward" ADD CONSTRAINT "BonusAward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BonusAward" ADD CONSTRAINT "BonusAward_givenById_fkey" FOREIGN KEY ("givenById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
