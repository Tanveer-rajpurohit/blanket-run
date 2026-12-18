import { startDynamo } from "./_dynamo.mjs";

const db = await startDynamo({ port: 8000 });
console.log(`DynamoDB Local with table ready at ${db.endpoint}. Ctrl+C to stop.`);
process.on("SIGINT", () => {
  db.stop();
  process.exit(0);
});
setInterval(() => {}, 1 << 30);
