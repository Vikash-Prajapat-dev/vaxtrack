// End-to-end tests. They need PostgreSQL (docker compose up -d db) and use their
// own database, vaxtrack_e2e_test, which they empty. They build the app and run
// it on port 3099, so a running clinic app on 3011 is not touched.
import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (existsSync(".env")) process.loadEnvFile(".env");

const source = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL;
if (!source) throw new Error("Set DATABASE_URL or E2E_DATABASE_URL");
const database = new URL(source);
if (!process.env.E2E_DATABASE_URL) database.pathname = "/vaxtrack_e2e_test";

const port = Number(process.env.E2E_PORT ?? 3099);
const baseURL = `http://localhost:${port}`;
const clockFile = join(tmpdir(), `vaxtrack-e2e-clock-${port}`);
process.env.E2E_CLOCK_FILE = clockFile; // the test writes to it

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    {
      name: "chromium",
      // PW_CHANNEL=msedge or chrome uses a browser already on the computer.
      use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL },
    },
  ],
  webServer: {
    command: `npx tsx tests/e2e/prepare-db.ts && npm run build && npx next start -p ${port}`,
    url: `${baseURL}/api/health`,
    // Never type into whatever else happens to be listening on this port.
    reuseExistingServer: false,
    timeout: 600_000,
    env: {
      DATABASE_URL: database.toString(),
      AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else",
      DEMO_MODE: "false",
      E2E_CLOCK_FILE: clockFile,
      NODE_OPTIONS: "--import ./tests/e2e/fake-clock.mjs",
    },
  },
});
