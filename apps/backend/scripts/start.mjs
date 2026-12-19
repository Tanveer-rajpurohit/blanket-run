// Container entrypoint: prepare the table (DynamoDB Local only), seed an empty
// database for demos, then start the HTTP API. On AWS the table comes from CDK.
import { ensureTable } from "./_dynamo.mjs";
import { getBoard } from "../src/board/service.ts";
import { seed } from "../src/seed.ts";
import { seedOrgs } from "../src/orgs/seed.ts";

const endpoint = process.env.DYNAMODB_ENDPOINT;
if (endpoint) await ensureTable(endpoint, process.env.TABLE_NAME || "BlanketRunTable");

if (process.env.SEED_ON_START === "true") {
  const board = await getBoard();
  if (board.points.length === 0) {
    await seed();
    await seedOrgs();
    console.log("Seeded demo data into an empty table.");
  }
}

await import("../src/local.ts");
