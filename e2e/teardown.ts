import { createRequire } from "node:module";
import { join } from "node:path";

/** Drops the table this run created. */
export default async function teardown() {
  const backend = createRequire(join(__dirname, "../apps/backend/package.json"));
  const { DeleteTableCommand, DynamoDBClient } = backend("@aws-sdk/client-dynamodb");
  const client = new DynamoDBClient({
    region: "ap-south-1",
    endpoint: process.env.DYNAMODB_TEST_ENDPOINT ?? "http://127.0.0.1:8000",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  await client.send(new DeleteTableCommand({ TableName: process.env.E2E_TABLE })).catch(() => undefined);
}
