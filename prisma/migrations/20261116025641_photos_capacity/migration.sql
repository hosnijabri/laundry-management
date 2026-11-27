-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "dailyCapacity" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "GarmentPhoto" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "orderItemId" UUID NOT NULL,
    "data" BYTEA NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GarmentPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GarmentPhoto_orderId_idx" ON "GarmentPhoto"("orderId");

-- CreateIndex
CREATE INDEX "GarmentPhoto_orderItemId_idx" ON "GarmentPhoto"("orderItemId");

-- AddForeignKey
ALTER TABLE "GarmentPhoto" ADD CONSTRAINT "GarmentPhoto_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GarmentPhoto" ADD CONSTRAINT "GarmentPhoto_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GarmentPhoto" ADD CONSTRAINT "GarmentPhoto_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GarmentPhoto" ADD CONSTRAINT "GarmentPhoto_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
