-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "customerPackId" UUID;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "customerPackId" UUID,
ALTER COLUMN "orderId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "PackPlan" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameFr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "price" DECIMAL(10,3) NOT NULL,
    "quota" INTEGER NOT NULL,
    "validDays" INTEGER NOT NULL DEFAULT 30,
    "garmentTypeIds" TEXT[],
    "serviceIds" TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPack" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameFr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "price" DECIMAL(10,3) NOT NULL,
    "quota" INTEGER NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,
    "garmentTypeIds" TEXT[],
    "serviceIds" TEXT[],
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "CustomerPack_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PackPlan_tenantId_idx" ON "PackPlan"("tenantId");

-- CreateIndex
CREATE INDEX "CustomerPack_tenantId_customerId_idx" ON "CustomerPack"("tenantId", "customerId");

-- CreateIndex
CREATE INDEX "Payment_customerPackId_idx" ON "Payment"("customerPackId");

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_customerPackId_fkey" FOREIGN KEY ("customerPackId") REFERENCES "CustomerPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_customerPackId_fkey" FOREIGN KEY ("customerPackId") REFERENCES "CustomerPack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackPlan" ADD CONSTRAINT "PackPlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPack" ADD CONSTRAINT "CustomerPack_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPack" ADD CONSTRAINT "CustomerPack_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPack" ADD CONSTRAINT "CustomerPack_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PackPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A payment belongs to exactly one order or one pack sale.
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_one_owner" CHECK (num_nonnulls("orderId", "customerPackId") = 1);
-- A pack never pays for more garments than it holds.
ALTER TABLE "CustomerPack" ADD CONSTRAINT "CustomerPack_used_range" CHECK ("used" >= 0 AND "used" <= "quota");
ALTER TABLE "PackPlan" ADD CONSTRAINT "PackPlan_terms" CHECK ("quota" > 0 AND "price" >= 0 AND "validDays" >= 0);
