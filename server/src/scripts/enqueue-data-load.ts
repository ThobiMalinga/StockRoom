import "dotenv/config";
import { dataLoadQueue } from "../queues/dataLoad.queue.js";

async function main() {
  const filePath = process.env.DATA_FILE_PATH ?? "data/GK_ITEM_EXPORT_19NOV.xlsx";
  const job = await dataLoadQueue.add("load-items", { filePath });
  console.log(`queued job ${job.id}`);
  await dataLoadQueue.close();
}

main();