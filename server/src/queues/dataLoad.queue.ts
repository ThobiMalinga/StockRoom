import { Queue } from "bullmq";
import { connection } from "./connection";

export const DATA_LOAD_QUEUE = "data-load";
export const dataLoadQueue = new Queue(DATA_LOAD_QUEUE, { connection });