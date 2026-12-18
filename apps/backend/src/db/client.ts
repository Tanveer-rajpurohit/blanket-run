import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { config } from "../config.ts";

let cached: { key: string; doc: DynamoDBDocumentClient } | undefined;

/** Document client. Re-created if the endpoint changes (tests). */
export function doc(): DynamoDBDocumentClient {
  const c = config();
  const key = `${c.region}|${c.endpoint ?? ""}`;
  if (cached?.key === key) return cached.doc;
  const client = new DynamoDBClient({
    region: c.region,
    ...(c.endpoint
      ? {
          endpoint: c.endpoint,
          credentials: { accessKeyId: "local", secretAccessKey: "local" },
        }
      : {}),
  });
  const document = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
  cached = { key, doc: document };
  return document;
}

export const table = () => config().table;
