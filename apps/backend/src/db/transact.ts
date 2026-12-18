import { TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { unmarshall } from "@aws-sdk/util-dynamodb";
import { doc } from "./client.ts";

export interface TxReason {
  code?: string;
  item?: Record<string, unknown>;
}

/** The transaction was cancelled by a failed condition (not a transient error). */
export class TxCancelled extends Error {
  reasons: TxReason[];
  constructor(reasons: TxReason[]) {
    super("Transaction cancelled");
    this.reasons = reasons;
  }
  failed(index: number) {
    return this.reasons[index]?.code === "ConditionalCheckFailed";
  }
}

type Items = ConstructorParameters<typeof TransactWriteCommand>[0]["TransactItems"];
const transient = new Set([
  "TransactionConflict",
  "ThrottlingError",
  "ProvisionedThroughputExceeded",
]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * TransactWriteItems with bounded retry for transient conflicts (several
 * transactions touching the same item at once). Real condition failures are
 * never retried here; they surface as TxCancelled.
 */
export async function transact(items: Items) {
  for (let attempt = 0; ; attempt++) {
    try {
      await doc().send(new TransactWriteCommand({ TransactItems: items }));
      return;
    } catch (error) {
      const e = error as {
        name?: string;
        CancellationReasons?: { Code?: string; Item?: Record<string, never> }[];
      };
      if (e.name !== "TransactionCanceledException") throw error;
      const reasons = e.CancellationReasons ?? [];
      if (reasons.some((r) => transient.has(r.Code ?? "")) && attempt < 10) {
        await sleep(15 * 2 ** Math.min(attempt, 4) + Math.random() * 25);
        continue;
      }
      throw new TxCancelled(
        reasons.map((r) => ({
          code: r.Code,
          item: r.Item ? unmarshall(r.Item) : undefined,
        })),
      );
    }
  }
}
