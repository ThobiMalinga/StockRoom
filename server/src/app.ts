import "dotenv/config";
import express from "express";
import { Pool } from "pg";
import { Redis } from "ioredis";
import { createCount, approveCount } from "./counts/count.service.js";
import { authRouter, requireAuth } from "./auth.js";
import { prisma } from "./db.js";
import cors from "cors";
import { createPurchaseOrder,
  getPurchaseOrder,
  receiveAgainstLine,
  NotFoundError,
  OverReceiptError,
} from "./purchaseOrders/po.service.js";

const app = express();
app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:5173" }));
app.use(express.json());

app.use(authRouter);

app.get("/stock", requireAuth, async (_req, res) => {
  const { companyId } = res.locals.user; // from the token, never the request
  const rows = await prisma.movement.groupBy({
    by: ["itemId", "siteId"],
    where: { companyId },
    _sum: { quantity: true },
  });
  res.json(rows.map((r) => ({ itemId: r.itemId, siteId: r.siteId, quantity: r._sum.quantity ?? 0 })));
});

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const redis = new Redis(process.env.REDIS_URL!);

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    await redis.ping();
    res.json({ status: "ok", postgres: "up", redis: "up" });
  } catch (err) {
    res.status(500).json({ status: "error", message: String(err) });
  }
});

app.post("/counts", async (req, res) => {
  const { companyId, itemId, siteId, countedQuantity, countedById } = req.body ?? {};
  if (
    typeof companyId !== "string" ||
    typeof itemId !== "string" ||
    typeof siteId !== "string" ||
    typeof countedById !== "string" ||
    !Number.isInteger(countedQuantity) ||
    countedQuantity < 0
  ) {
    res.status(400).json({
      error: "companyId, itemId, siteId, countedById and a whole-number countedQuantity (0 or more) are required",
    });
    return;
  }
  const count = await createCount({ companyId, itemId, siteId, countedQuantity, countedById });
  res.status(201).json(count);
});

app.post("/counts/:id/approve", async (req, res) => {
  const { companyId, approvedById } = req.body ?? {};
  if (typeof companyId !== "string" || typeof approvedById !== "string") {
    res.status(400).json({ error: "companyId and approvedById are required" });
    return;
  }
  try {
    const result = await approveCount(companyId, req.params.id, approvedById);
    res.json(result);
  } catch (err) {
    const message = (err as Error).message;
    res.status(message === "NOT_FOUND" ? 404 : 409).json({ error: message });
  }
});

app.post("/api/v1/purchase-orders", async (req, res) => {
  const { companyId, supplierId, siteId, createdById, lines } = req.body ?? {};
  const validLines =
    Array.isArray(lines) &&
    lines.length > 0 &&
    lines.every(
      (l: any) => typeof l?.itemId === "string" && Number.isInteger(l?.orderedQuantity) && l.orderedQuantity > 0,
    );
  if (
    typeof companyId !== "string" ||
    typeof supplierId !== "string" ||
    typeof siteId !== "string" ||
    typeof createdById !== "string" ||
    !validLines
  ) {
    res.status(400).json({ error: "companyId, supplierId, siteId, createdById and at least one line (itemId, whole-number orderedQuantity above 0) are required" });
    return;
  }
  const po = await createPurchaseOrder({ companyId, supplierId, siteId, createdById, lines });
  res.status(201).json(po);
});

app.get("/api/v1/purchase-orders/:id", async (req, res) => {
  const companyId = req.query.companyId;
  if (typeof companyId !== "string") {
    res.status(400).json({ error: "companyId is required" });
    return;
  }
  try {
    res.json(await getPurchaseOrder(companyId, req.params.id));
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: err.message });
      return;
    }
    throw err;
  }
});

app.post("/api/v1/receipts", async (req, res) => {
  const { companyId, purchaseOrderLineId, quantity, batchNumber, expiryDate, receivedById } = req.body ?? {};
  const expiry = typeof expiryDate === "string" ? new Date(expiryDate) : null;
  if (
    typeof companyId !== "string" ||
    typeof purchaseOrderLineId !== "string" ||
    typeof receivedById !== "string" ||
    !Number.isInteger(quantity) ||
    quantity <= 0 ||
    typeof batchNumber !== "string" ||
    batchNumber.trim() === "" ||
    !expiry ||
    Number.isNaN(expiry.getTime())
  ) {
    res.status(400).json({ error: "companyId, purchaseOrderLineId, receivedById, a whole-number quantity above 0, batchNumber and expiryDate (YYYY-MM-DD) are required" });
    return;
  }
  try {
    const result = await receiveAgainstLine({
      companyId,
      purchaseOrderLineId,
      quantity,
      batchNumber: batchNumber.trim(),
      expiryDate: expiry,
      receivedById,
    });
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: err.message });
      return;
    }
    if (err instanceof OverReceiptError) {
      res.status(409).json({ error: "OVER_RECEIPT", message: err.message, openQuantity: err.openQuantity });
      return;
    }
    throw err;
  }
});

export { app };