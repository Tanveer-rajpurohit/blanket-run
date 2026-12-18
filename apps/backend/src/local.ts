import { createApiServer } from "./http/server.ts";

const port = Number(process.env.PORT || 3002);
createApiServer().listen(port, "127.0.0.1", () =>
  console.log(`Blanket Run API on http://127.0.0.1:${port}/api`),
);
