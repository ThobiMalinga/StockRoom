import { prisma } from "../prisma.js";

export class NotFoundError extends Error {}

export class OverReceiptError extends Error {
  constructor(
    public openQuantity: number,
    public attempted: number,
  ) {
    super(`Cannot receive ${attempted}: only ${openQuantity} still open on this order line`);
  }
}

export async function createPurchaseOrder(input: {
  companyId: string;
  supplierId: string;
  siteId: string;
  createdById: string;
  lines: { itemId: string; orderedQuantity: number }[];
}) {
  return prisma.purchaseOrder.create({
    data: {
      companyId: input.companyId,
      supplierId: input.supplierId,
      siteId: input.siteId,
      createdById: input.createdById,
      lines: {
        create: input.lines.map((l) => ({
          companyId: input.companyId,
          itemId: l.itemId,
          orderedQuantity: l.orderedQuantity,
        })),
      },
    },
    include: { lines: true },
  });
}

export async function getPurchaseOrder(companyId: string, id: string) {
  const po = await prisma.purchaseOrder.findFirst({
    where: { id, companyId },
    include: { lines: true },
  });
  if (!po) throw new NotFoundError("Purchase order not found");
  return {
    ...po,
    lines: po.lines.map((l) => ({
      ...l,
      openQuantity: l.orderedQuantity - l.receivedQuantity,
    })),
  };
}

export async function receiveAgainstLine(input: {
  companyId: string;
  purchaseOrderLineId: string;
  quantity: number;
  batchNumber: string;
  expiryDate: Date;
  receivedById: string;
}) {
  return prisma.$transaction(async (tx) => {
    // Scoped by company: another company's line is "not found"
    const line = await tx.purchaseOrderLine.findFirst({
      where: { id: input.purchaseOrderLineId, companyId: input.companyId },
      include: { purchaseOrder: true },
    });
    if (!line) throw new NotFoundError("Purchase order line not found");

    // One atomic statement: add the quantity only if the new total stays within
    // the ordered quantity. Two simultaneous receipts cannot both slip through.
    const updated = await tx.$executeRaw`
      UPDATE "purchase_order_lines"
      SET "receivedQuantity" = "receivedQuantity" + ${input.quantity}::int
      WHERE "id" = ${line.id}
        AND "companyId" = ${input.companyId}
        AND "receivedQuantity" + ${input.quantity}::int <= "orderedQuantity"`;

    if (updated === 0) {
      const current = await tx.purchaseOrderLine.findUniqueOrThrow({ where: { id: line.id } });
      throw new OverReceiptError(current.orderedQuantity - current.receivedQuantity, input.quantity);
    }

    // Stock changes only through a ledger entry (R9)
    const movement = await tx.movement.create({
      data: {
        companyId: input.companyId,
        itemId: line.itemId,
        siteId: line.purchaseOrder.siteId,
        quantity: input.quantity,
        actorId: input.receivedById,
      },
    });

    const receipt = await tx.receipt.create({
      data: {
        companyId: input.companyId,
        purchaseOrderLineId: line.id,
        siteId: line.purchaseOrder.siteId,
        itemId: line.itemId,
        quantity: input.quantity,
        batchNumber: input.batchNumber,
        expiryDate: input.expiryDate,
        receivedById: input.receivedById,
        movementId: movement.id,
      },
    });

    const after = await tx.purchaseOrderLine.findUniqueOrThrow({ where: { id: line.id } });
    return {
      receipt,
      orderedQuantity: after.orderedQuantity,
      receivedQuantity: after.receivedQuantity,
      openQuantity: after.orderedQuantity - after.receivedQuantity,
    };
  });
}