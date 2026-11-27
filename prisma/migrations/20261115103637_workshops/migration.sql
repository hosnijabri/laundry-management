-- Workshops: where garments are processed. Existing data goes to one "main laundry" workshop per tenant.

-- CreateTable
CREATE TABLE "Workshop" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameFr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Workshop_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Workshop_tenantId_idx" ON "Workshop"("tenantId");

-- AddForeignKey
ALTER TABLE "Workshop" ADD CONSTRAINT "Workshop_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: one main workshop per existing tenant
INSERT INTO "Workshop" ("id", "tenantId", "nameAr", "nameFr", "nameEn", "sortOrder")
SELECT gen_random_uuid(), "id", 'المغسلة', 'Blanchisserie', 'Main laundry', 0 FROM "Tenant";

-- AlterTable
ALTER TABLE "GarmentType" ADD COLUMN "workshopId" UUID;
ALTER TABLE "OrderItem" ADD COLUMN "workshopId" UUID;
ALTER TABLE "User" ADD COLUMN "workshopId" UUID;

UPDATE "GarmentType" g SET "workshopId" = w."id" FROM "Workshop" w WHERE w."tenantId" = g."tenantId";
UPDATE "OrderItem" i SET "workshopId" = g."workshopId" FROM "GarmentType" g WHERE g."id" = i."garmentTypeId";

ALTER TABLE "GarmentType" ALTER COLUMN "workshopId" SET NOT NULL;
ALTER TABLE "OrderItem" ALTER COLUMN "workshopId" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GarmentType" ADD CONSTRAINT "GarmentType_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
