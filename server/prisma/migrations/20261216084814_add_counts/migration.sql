-- CreateEnum
CREATE TYPE "CountStatus" AS ENUM ('PENDING', 'NO_DIFFERENCE', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "counts" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "countedQuantity" INTEGER NOT NULL,
    "systemQuantity" INTEGER NOT NULL,
    "status" "CountStatus" NOT NULL DEFAULT 'PENDING',
    "countedById" TEXT NOT NULL,
    "countedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "adjustmentMovementId" TEXT,

    CONSTRAINT "counts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "counts_adjustmentMovementId_key" ON "counts"("adjustmentMovementId");

-- CreateIndex
CREATE INDEX "counts_companyId_itemId_siteId_idx" ON "counts"("companyId", "itemId", "siteId");

-- AddForeignKey
ALTER TABLE "counts" ADD CONSTRAINT "counts_adjustmentMovementId_fkey" FOREIGN KEY ("adjustmentMovementId") REFERENCES "movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
