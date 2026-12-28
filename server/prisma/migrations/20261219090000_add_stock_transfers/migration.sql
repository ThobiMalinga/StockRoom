CREATE TABLE "StockTransfer" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fromSiteId" TEXT NOT NULL,
    "toSiteId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dispatchedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),

    CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StockTransfer_status_check"
        CHECK ("status" IN ('CREATED', 'DISPATCHED', 'RECEIVED')),
    CONSTRAINT "StockTransfer_different_sites_check"
        CHECK ("fromSiteId" <> "toSiteId"),
    CONSTRAINT "StockTransfer_company_fkey"
        FOREIGN KEY ("companyId") REFERENCES "Company"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockTransfer_fromSite_fkey"
        FOREIGN KEY ("fromSiteId") REFERENCES "Site"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockTransfer_toSite_fkey"
        FOREIGN KEY ("toSiteId") REFERENCES "Site"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "StockTransferItem" (
    "id" TEXT NOT NULL,
    "transferId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "StockTransferItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StockTransferItem_quantity_check"
        CHECK ("quantity" > 0),
    CONSTRAINT "StockTransferItem_transfer_fkey"
        FOREIGN KEY ("transferId") REFERENCES "StockTransfer"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockTransferItem_item_fkey"
        FOREIGN KEY ("itemId") REFERENCES "ItemVariant"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "StockTransfer_companyId_status_idx"
ON "StockTransfer"("companyId", "status");

CREATE INDEX "StockTransferItem_transferId_idx"
ON "StockTransferItem"("transferId");
