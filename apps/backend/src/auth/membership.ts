import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { table, doc } from "../db/client.ts";
import { get } from "../board/service.ts";
import { AppError } from "../shared/errors.ts";
import type { Role } from "./identity.ts";

const memberKey = (sub: string) => ({ PK: `USER#${sub}`, SK: "META" });

export const otherPlace = () =>
  new AppError(403, "FORBIDDEN", "Your account already belongs to another place.");

/**
 * The write that ties an account to its place. An account keeps its first
 * place: the condition fails if it already belongs to a different one.
 */
export function membershipPut(sub: string, placeId: string, role: Role) {
  return {
    TableName: table(),
    Item: { ...memberKey(sub), type: "MEMBERSHIP", placeId, role, updatedAt: new Date().toISOString() },
    ConditionExpression: "attribute_not_exists(PK) OR placeId = :place",
    ExpressionAttributeValues: { ":place": placeId },
  };
}

export async function setMembership(sub: string, placeId: string, role: Role) {
  await doc()
    .send(new PutCommand(membershipPut(sub, placeId, role)))
    .catch((e: { name?: string }) => {
      if (e.name === "ConditionalCheckFailedException") throw otherPlace();
      throw e;
    });
}

/** The place this account registered or claimed, if any. */
export async function membershipOf(sub: string): Promise<string | undefined> {
  return (await get(memberKey(sub)))?.placeId;
}
