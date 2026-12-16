import "dotenv/config";
import express from "express";
import { Pool } from "pg";
import { Redis } from "ioredis";
import { createCount, approveCount } from "./counts/count.service.js";

const app = express();
app.use(express.json());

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

const port = Number(process.env.PORT) || 3001;
app.listen(port, "0.0.0.0", () => {
  console.log(`API listening on port ${port}`);
});