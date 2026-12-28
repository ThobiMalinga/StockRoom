-- Remove the old status constraint
ALTER TABLE "StockTransfer"
DROP CONSTRAINT "StockTransfer_status_check";

-- Convert existing CREATED transfers to DRAFT
UPDATE "StockTransfer"
SET "status" = 'DRAFT'
WHERE "status" = 'CREATED';

-- Set the new default status
ALTER TABLE "StockTransfer"
ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- Allow only the three required statuses
ALTER TABLE "StockTransfer"
ADD CONSTRAINT "StockTransfer_status_check"
CHECK ("status" IN ('DRAFT', 'DISPATCHED', 'RECEIVED'));