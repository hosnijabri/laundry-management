-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "familyName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "familyPhone" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Delivery" ADD COLUMN     "standingId" UUID;

-- CreateTable
CREATE TABLE "StandingPickup" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "slot" TEXT NOT NULL DEFAULT 'morning',
    "address" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StandingPickup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StandingPickup_customerId_key" ON "StandingPickup"("customerId");

-- CreateIndex
CREATE INDEX "StandingPickup_tenantId_active_idx" ON "StandingPickup"("tenantId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_standingId_scheduledFor_key" ON "Delivery"("standingId", "scheduledFor");

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_standingId_fkey" FOREIGN KEY ("standingId") REFERENCES "StandingPickup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StandingPickup" ADD CONSTRAINT "StandingPickup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StandingPickup" ADD CONSTRAINT "StandingPickup_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Guard rails the app relies on.
ALTER TABLE "StandingPickup" ADD CONSTRAINT "StandingPickup_weekday_range" CHECK ("weekday" BETWEEN 0 AND 6);
