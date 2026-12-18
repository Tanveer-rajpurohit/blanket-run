import { ensureTable } from "./_dynamo.mjs";
import { seed } from "../src/seed.ts";

if (process.env.DYNAMODB_ENDPOINT)
  await ensureTable(process.env.DYNAMODB_ENDPOINT, process.env.TABLE_NAME || "BlanketRunTable");
await seed();
console.log("Seeded demo points, shelters, stock and needs.");
