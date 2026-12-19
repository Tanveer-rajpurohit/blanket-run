import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CreateTableCommand,
  DeleteTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
} from "@aws-sdk/client-dynamodb";
import { tableDefinition } from "../src/db/table.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const dir = path.join(root, ".tools", "dynamodb-local");

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function ensureTable(endpoint, name) {
  const client = new DynamoDBClient({
    region: "ap-south-1",
    endpoint,
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  for (let i = 0; i < 40; i++) {
    try {
      await client.send(new DescribeTableCommand({ TableName: name }));
      return;
    } catch (e) {
      if (e.name === "ResourceNotFoundException") {
        await client.send(new CreateTableCommand(tableDefinition(name)));
        return;
      }
      await sleep(250);
    }
  }
  throw new Error("DynamoDB Local did not become ready");
}

/** Start DynamoDB Local (in memory). Returns { endpoint, stop }. */
export async function startDynamo({ port, name = "BlanketRunTable" } = {}) {
  // Reuse a running DynamoDB Local (e.g. `docker compose up dynamodb`) instead
  // of the jar. Each run gets its own table so runs never see each other's data.
  const shared = process.env.DYNAMODB_TEST_ENDPOINT;
  if (shared) {
    const table = `${name}-test-${Date.now()}-${process.pid}`;
    process.env.TABLE_NAME = table;
    await ensureTable(shared, table);
    const client = new DynamoDBClient({
      region: "ap-south-1",
      endpoint: shared,
      credentials: { accessKeyId: "local", secretAccessKey: "local" },
    });
    return {
      endpoint: shared,
      stop: () => client.send(new DeleteTableCommand({ TableName: table })).catch(() => undefined),
    };
  }
  if (!existsSync(path.join(dir, "DynamoDBLocal.jar")))
    throw new Error(`DynamoDB Local not found in ${dir}. See README.`);
  const p = port ?? (await freePort());
  const child = spawn(
    "java",
    ["-Djava.library.path=./DynamoDBLocal_lib", "-jar", "DynamoDBLocal.jar", "-inMemory", "-port", String(p)],
    { cwd: dir, stdio: "ignore" },
  );
  const endpoint = `http://127.0.0.1:${p}`;
  await ensureTable(endpoint, name);
  return {
    endpoint,
    stop: () => child.kill(),
  };
}
