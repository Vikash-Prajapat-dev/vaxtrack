// API and database tests. They need PostgreSQL (docker compose up -d db) and use
// a separate database, vaxtrack_test, which they empty.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) process.loadEnvFile(".env");

const source = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
if (!source) throw new Error("Set DATABASE_URL or TEST_DATABASE_URL");
const url = new URL(source);
if (!process.env.TEST_DATABASE_URL) url.pathname = "/vaxtrack_test";
if (!url.pathname.endsWith("_test")) throw new Error("The test database name must end in _test");

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["tests/api/**/*.test.ts"],
    env: { DATABASE_URL: url.toString() },
    globalSetup: ["tests/api/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 90_000,
    hookTimeout: 120_000,
  },
});
