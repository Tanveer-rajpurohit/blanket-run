import { createApiServer } from "./http/server.ts";

const port = Number(process.env.PORT || 3002);
// Containers must listen on 0.0.0.0; a laptop dev server stays on loopback.
const host = process.env.HOST || "127.0.0.1";
createApiServer().listen(port, host, () =>
  console.log(`Blanket Run API on http://${host}:${port}/api`),
);
