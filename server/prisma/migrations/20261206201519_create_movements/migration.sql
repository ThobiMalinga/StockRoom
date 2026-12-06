-- CreateTable
CREATE TABLE "movements" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "movements_companyId_itemId_siteId_idx" ON "movements"("companyId", "itemId", "siteId");


CREATE OR REPLACE FUNCTION movements_block_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'movements is append-only: % not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER movements_no_update_delete
BEFORE UPDATE OR DELETE ON "movements"
FOR EACH ROW EXECUTE FUNCTION movements_block_change();