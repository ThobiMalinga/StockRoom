import { prisma } from "../prisma.js";

// Stock on hand is derived from the ledger: the sum of all movements
export async function getSystemQuantity(companyId: string, itemId: string, siteId: string) {
  const result = await prisma.movement.aggregate({
    where: { companyId, itemId, siteId },
    _sum: { quantity: true },
  });
  return result._sum.quantity ?? 0;
}

export async function createCount(input: {
  companyId: string;
  itemId: string;
  siteId: string;
  countedQuantity: number;
  countedById: string;
}) {
  const systemQuantity = await getSystemQuantity(input.companyId, input.itemId, input.siteId);
  const difference = input.countedQuantity - systemQuantity;

  // No movement is created here, whatever the difference
  return prisma.count.create({
    data: {
      ...input,
      systemQuantity,
      status: difference === 0 ? "NO_DIFFERENCE" : "PENDING",
    },
  });
}

export async function approveCount(companyId: string, countId: string, approvedById: string) {
  return prisma.$transaction(async (tx) => {
    // Scoped by company so one client can't approve another client's count
    const count = await tx.count.findFirst({ where: { id: countId, companyId } });
    if (!count) throw new Error("NOT_FOUND");
    if (count.status !== "PENDING") {
      throw new Error(`Count is ${count.status}; only PENDING counts can be approved`);
    }

    const movement = await tx.movement.create({
      data: {
        companyId: count.companyId,
        itemId: count.itemId,
        siteId: count.siteId,
        quantity: count.countedQuantity - count.systemQuantity,
        actorId: approvedById,
      },
    });

    // Only flips the status if it is still PENDING, so a count can't be approved twice
    const updated = await tx.count.updateMany({
      where: { id: countId, companyId, status: "PENDING" },
      data: {
        status: "APPROVED",
        approvedById,
        approvedAt: new Date(),
        adjustmentMovementId: movement.id,
      },
    });
    if (updated.count === 0) throw new Error("Count was already processed");

    return { countId, movementId: movement.id, adjustment: movement.quantity };
  });
}