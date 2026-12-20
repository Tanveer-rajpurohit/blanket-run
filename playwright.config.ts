import { defineConfig, devices } from "@playwright/test";

// Own ports and an own table, so a run never touches the dev servers on 3001 and 3002 or their data.
const API_PORT = 3004;
const WEB_PORT = 3003;
const table = (process.env.E2E_TABLE ??= `e2e-${Date.now()}`);
const dynamo = process.env.DYNAMODB_TEST_ENDPOINT ?? "http://127.0.0.1:8000";

export default defineConfig({
  testDir: "e2e",
  globalTeardown: "./e2e/teardown.ts",
  // Both sizes share one API; every test makes its own accounts and places in it.
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${WEB_PORT}`, screenshot: "only-on-failure", trace: "retain-on-failure", reducedMotion: "reduce" },
  projects: [
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: "node --experimental-strip-types --no-warnings apps/backend/scripts/start.mjs",
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      env: {
        PORT: String(API_PORT),
        AUTH_MODE: "demo",
        TABLE_NAME: table,
        DYNAMODB_ENDPOINT: dynamo,
        SEED_ON_START: "true",
        PHOTO_BUCKET: "blanket-run-photos",
        S3_ENDPOINT: process.env.S3_ENDPOINT ?? "http://127.0.0.1:9090",
      },
    },
    {
      // Next is started directly: through pnpm it outlives the run on Linux and CI never finishes.
      command: `node node_modules/next/dist/bin/next dev --port ${WEB_PORT}`,
      cwd: "apps/web",
      url: `http://localhost:${WEB_PORT}/login`,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_USE_MOCK: "false",
        NEXT_PUBLIC_AUTH_MODE: "demo",
        NEXT_PUBLIC_API_URL: `http://127.0.0.1:${API_PORT}/api`,
      },
    },
  ],
});
