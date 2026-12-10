import "dotenv/config";
import express from "express";
import { Pool } from "pg";
import { Redis } from "ioredis";

const app = express();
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

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`API listening on port ${port}`));