-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "portalToken" UUID;

-- AlterTable
ALTER TABLE "Delivery" ADD COLUMN     "items" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "slot" TEXT NOT NULL DEFAULT '',
ALTER COLUMN "createdById" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Customer_portalToken_key" ON "Customer"("portalToken");

