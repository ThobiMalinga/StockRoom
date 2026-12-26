import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../prisma.js";
import {
  createPurchaseOrder,
  getPurchaseOrder,
  receiveAgainstLine,
  OverReceiptError,
} from "./po.service.js";

// A fresh company per run. The ledger is append-only, so tests never delete anything.
const companyId = `test-${randomUUID()}`;
const batch = { batchNumber: "B001", expiryDate: new Date("2027-03-31"), receivedById: "tester" };

async function newLine(orderedQuantity: number) {
  const po = await createPurchaseOrder({
    companyId,
    supplierId: "SUP-1",
    siteId: "SITE-1",
    createdById: "tester",
    lines: [{ itemId: `ITEM-${randomUUID()}`, orderedQuantity }],
  });
  return po.lines[0]!;
}

async function stockOf(itemId: string) {
  const r = await prisma.movement.aggregate({ where: { companyId, itemId }, _sum: { quantity: true } });
  return r._sum.quantity ?? 0;
}

describe("receiving against a purchase order", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("saves a part receipt of 3 of 5 and shows 2 still open", async () => {
    const line = await newLine(5);

    const result = await receiveAgainstLine({ companyId, purchaseOrderLineId: line.id, quantity: 3, ...batch });
    expect(result.receivedQuantity).toBe(3);
    expect(result.openQuantity).toBe(2);

    const po = await getPurchaseOrder(companyId, line.purchaseOrderId);
    expect(po.lines[0]!.openQuantity).toBe(2);
    expect(await stockOf(line.itemId)).toBe(3);
  });

  it("refuses an over-receipt and changes nothing", async () => {
    const line = await newLine(5);
    await receiveAgainstLine({ companyId, purchaseOrderLineId: line.id, quantity: 3, ...batch });

    await expect(
      receiveAgainstLine({ companyId, purchaseOrderLineId: line.id, quantity: 3, ...batch }),
    ).rejects.toBeInstanceOf(OverReceiptError);

    const po = await getPurchaseOrder(companyId, line.purchaseOrderId);
    expect(po.lines[0]!.receivedQuantity).toBe(3);
    expect(await stockOf(line.itemId)).toBe(3);
  });

  it("lets only one of two simultaneous receipts through when both cannot fit", async () => {
    const line = await newLine(5);
    const attempt = () =>
      receiveAgainstLine({ companyId, purchaseOrderLineId: line.id, quantity: 3, ...batch });

    const results = await Promise.allSettled([attempt(), attempt()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(line.itemId)).toBe(3);
  });
});