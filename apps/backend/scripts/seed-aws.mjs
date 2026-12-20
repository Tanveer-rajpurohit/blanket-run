// Seeds the deployed table once, so the demo never opens on an empty map.
// OWNERS is JSON from place id to the Cognito user id (sub) of that place's account.
// Usage: AWS_PROFILE=... TABLE_NAME=BlanketRunTable OWNERS='{"seva":"<sub>"}' pnpm --filter backend seed:aws
import { getBoard } from "../src/board/service.ts";
import { seed } from "../src/seed.ts";
import { seedOrgs } from "../src/orgs/seed.ts";

if (process.env.DYNAMODB_ENDPOINT) throw new Error("seed:aws seeds the AWS table; unset DYNAMODB_ENDPOINT.");
const owners = JSON.parse(process.env.OWNERS || "{}");

const board = await getBoard();
if (board.points.length > 0) {
  console.log("The table already has places. Nothing seeded.");
} else {
  await seed();
  await seedOrgs((placeId) => owners[placeId] ?? `owner-${placeId}`);
  console.log(`Seeded demo data. Places with a real account: ${Object.keys(owners).join(", ") || "none"}.`);
}
