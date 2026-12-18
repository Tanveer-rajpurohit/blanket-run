import type { CreateTableCommandInput } from "@aws-sdk/client-dynamodb";

/** Mirror of infra/lib/data-stack.ts, used for DynamoDB Local and tests. */
export function tableDefinition(name: string): CreateTableCommandInput {
  const keys = ["PK", "SK"];
  for (const n of [1, 2, 3, 4]) keys.push(`GSI${n}PK`, `GSI${n}SK`);
  return {
    TableName: name,
    BillingMode: "PAY_PER_REQUEST",
    AttributeDefinitions: keys.map((AttributeName) => ({
      AttributeName,
      AttributeType: "S",
    })),
    KeySchema: [
      { AttributeName: "PK", KeyType: "HASH" },
      { AttributeName: "SK", KeyType: "RANGE" },
    ],
    GlobalSecondaryIndexes: [1, 2, 3, 4].map((n) => ({
      IndexName: `GSI${n}`,
      KeySchema: [
        { AttributeName: `GSI${n}PK`, KeyType: "HASH" },
        { AttributeName: `GSI${n}SK`, KeyType: "RANGE" },
      ],
      Projection: { ProjectionType: "ALL" },
    })),
  };
}
