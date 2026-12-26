import "dotenv/config";
import express from "express";
import { Pool, type PoolClient } from "pg";
import { Redis } from "ioredis";
import { randomUUID } from "node:crypto";

const app = express();
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const redis = new Redis(process.env.REDIS_URL!);

type TransferItem = {
  itemId: string;
  quantity: number;
};

async function rollback(client: PoolClient) {
  try {
    await client.query("ROLLBACK");
  } catch {
    // Preserve the original error.
  }
}

// Health check
app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    await redis.ping();

    res.json({
      status: "ok",
      postgres: "up",
      redis: "up",
    });
  } catch (err) {
    res.status(500).json({
      status: "error",
      message: String(err),
    });
  }
});

// Create a transfer
app.post("/api/transfers", async (req, res) => {
  const { companyId, fromSiteId, toSiteId, actorId, items } = req.body as {
    companyId?: string;
    fromSiteId?: string;
    toSiteId?: string;
    actorId?: string;
    items?: TransferItem[];
  };

  if (
    !companyId ||
    !fromSiteId ||
    !toSiteId ||
    !actorId ||
    fromSiteId === toSiteId ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    return res.status(400).json({
      error: "Valid company, sites, actor and items are required",
    });
  }

  const seenItems = new Set<string>();

  for (const item of items) {
    if (
      !item.itemId ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0 ||
      seenItems.has(item.itemId)
    ) {
      return res.status(400).json({
        error: "Items must have unique IDs and positive integer quantities",
      });
    }

    seenItems.add(item.itemId);
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const sites = await client.query(
      `SELECT id FROM "Site"
       WHERE "companyId" = $1
       AND id = ANY($2::text[])`,
      [companyId, [fromSiteId, toSiteId]],
    );

    if (sites.rowCount !== 2) {
      await rollback(client);
      return res.status(400).json({
        error: "Both sites must belong to this company",
      });
    }

    const itemIds = items.map((item) => item.itemId);

    const variants = await client.query(
      `SELECT id FROM "ItemVariant"
       WHERE "companyId" = $1
       AND id = ANY($2::text[])`,
      [companyId, itemIds],
    );

    if (variants.rowCount !== itemIds.length) {
      await rollback(client);
      return res.status(400).json({
        error: "One or more items do not belong to this company",
      });
    }

    const transferId = randomUUID();

    await client.query(
      `INSERT INTO "StockTransfer"
       ("id", "companyId", "fromSiteId", "toSiteId", "actorId")
       VALUES ($1, $2, $3, $4, $5)`,
      [transferId, companyId, fromSiteId, toSiteId, actorId],
    );

    for (const item of items) {
      await client.query(
        `INSERT INTO "StockTransferItem"
         ("id", "transferId", "itemId", "quantity")
         VALUES ($1, $2, $3, $4)`,
        [randomUUID(), transferId, item.itemId, item.quantity],
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Transfer created",
      transferId,
      status: "DRAFT",
    });
  } catch (err) {
    await rollback(client);
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// Dispatch a transfer
app.post("/api/transfers/:id/dispatch", async (req, res) => {
  const transferId = req.params.id;
  const { actorId } = req.body as { actorId?: string };

  if (!actorId) {
    return res.status(400).json({ error: "actorId is required" });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const transferResult = await client.query(
      `SELECT * FROM "StockTransfer"
       WHERE id = $1
       FOR UPDATE`,
      [transferId],
    );

    if (transferResult.rowCount !== 1) {
      await rollback(client);
      return res.status(404).json({ error: "Transfer not found" });
    }

    const transfer = transferResult.rows[0];

    if (transfer.status !== "DRAFT") {
      await rollback(client);
      return res.status(409).json({
        error: `Cannot dispatch a transfer with status ${transfer.status}`,
      });
    }

    // Serialize dispatches from the same source site.
    await client.query(`SELECT id FROM "Site" WHERE id = $1 FOR UPDATE`, [
      transfer.fromSiteId,
    ]);

    const itemsResult = await client.query(
      `SELECT "itemId", quantity
       FROM "StockTransferItem"
       WHERE "transferId" = $1`,
      [transferId],
    );

    for (const item of itemsResult.rows) {
      const stockResult = await client.query(
        `SELECT COALESCE(SUM(quantity), 0)::int AS available
         FROM movements
         WHERE "companyId" = $1
         AND "itemId" = $2
         AND "siteId" = $3`,
        [transfer.companyId, item.itemId, transfer.fromSiteId],
      );

      const available = stockResult.rows[0].available;

      if (available < item.quantity) {
        await rollback(client);
        return res.status(409).json({
          error: "Insufficient stock",
          itemId: item.itemId,
          available,
          requested: item.quantity,
        });
      }
    }

    // Deduct stock from the source site.
    for (const item of itemsResult.rows) {
      await client.query(
        `INSERT INTO movements
         ("id", "companyId", "itemId", "siteId",
          quantity, "actorId")
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          randomUUID(),
          transfer.companyId,
          item.itemId,
          transfer.fromSiteId,
          -item.quantity,
          actorId,
        ],
      );
    }

    await client.query(
      `UPDATE "StockTransfer"
       SET status = 'DISPATCHED',
           "dispatchedAt" = NOW()
       WHERE id = $1 AND status = 'DRAFT'`,
      [transferId],
    );

    await client.query("COMMIT");

    res.json({
      message: "Transfer dispatched successfully",
      transferId,
      status: "DISPATCHED",
    });
  } catch (err) {
    await rollback(client);
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// Receive a transfer
app.post("/api/transfers/:id/receive", async (req, res) => {
  const transferId = req.params.id;
  const { actorId } = req.body as { actorId?: string };

  if (!actorId) {
    return res.status(400).json({ error: "actorId is required" });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const transferResult = await client.query(
      `SELECT * FROM "StockTransfer"
       WHERE id = $1
       FOR UPDATE`,
      [transferId],
    );

    if (transferResult.rowCount !== 1) {
      await rollback(client);
      return res.status(404).json({ error: "Transfer not found" });
    }

    const transfer = transferResult.rows[0];

    if (transfer.status !== "DISPATCHED") {
      await rollback(client);
      return res.status(409).json({
        error: `Cannot receive a transfer with status ${transfer.status}`,
      });
    }

    const itemsResult = await client.query(
      `SELECT "itemId", quantity
       FROM "StockTransferItem"
       WHERE "transferId" = $1`,
      [transferId],
    );

    // Add stock to the destination site.
    for (const item of itemsResult.rows) {
      await client.query(
        `INSERT INTO movements
         ("id", "companyId", "itemId", "siteId",
          quantity, "actorId")
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          randomUUID(),
          transfer.companyId,
          item.itemId,
          transfer.toSiteId,
          item.quantity,
          actorId,
        ],
      );
    }

    await client.query(
      `UPDATE "StockTransfer"
       SET status = 'RECEIVED',
           "receivedAt" = NOW()
       WHERE id = $1 AND status = 'DISPATCHED'`,
      [transferId],
    );

    await client.query("COMMIT");

    res.json({
      message: "Transfer received successfully",
      transferId,
      status: "RECEIVED",
    });
  } catch (err) {
    await rollback(client);
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// View stock currently in transit
app.get("/api/transfers/in-transit", async (req, res) => {
  const companyId = req.query.companyId;

  if (typeof companyId !== "string" || !companyId) {
    return res.status(400).json({
      error: "companyId query parameter is required",
    });
  }

  try {
    const result = await pool.query(
      `SELECT
         t.id AS "transferId",
         t."fromSiteId",
         t."toSiteId",
         t.status,
         t."dispatchedAt",
         i."itemId",
         i.quantity
       FROM "StockTransfer" t
       JOIN "StockTransferItem" i
         ON i."transferId" = t.id
       WHERE t."companyId" = $1
         AND t.status = 'DISPATCHED'
       ORDER BY t."dispatchedAt"`,
      [companyId],
    );

    res.json({
      count: result.rowCount,
      transfers: result.rows,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.listen(3001, () => {
  console.log("API on http://localhost:3001");
});
import { app } from "./app.js";

const port = Number(process.env.PORT) || 3001;
app.listen(port, "0.0.0.0", () => {
  console.log(`API listening on port ${port}`);
});
