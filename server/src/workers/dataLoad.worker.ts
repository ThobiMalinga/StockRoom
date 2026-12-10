import "dotenv/config";
import path from "node:path";
import { Worker } from "bullmq";
import ExcelJS from "exceljs";
import { connection } from "../queues/connection.js";
import { DATA_LOAD_QUEUE } from "../queues/dataLoad.queue.js";

const worker = new Worker(
  DATA_LOAD_QUEUE,
  async (job) => {
    const filePath = path.resolve(job.data.filePath as string);
    console.log(`[data-load] job ${job.id}: reading ${filePath}`);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new Error(`No worksheet found in ${filePath}`);
    }

    const headers = (sheet.getRow(1).values as unknown[]).slice(1);
    const rowCount = sheet.actualRowCount - 1; // minus header row

    console.log(`[data-load] columns: ${headers.join(", ")}`);
    console.log(`[data-load] row count: ${rowCount}`);
    return { rowCount };
  },
  { connection },
);

worker.on("failed", (job, err) => {
  console.error(`[data-load] job ${job?.id} failed:`, err.message);
});

console.log("[data-load] worker waiting for jobs");