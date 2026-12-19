import { execSync } from "node:child_process";
import type { TestProject } from "vitest/node";

// Creates the test database if needed and brings it up to date.
export default function setup(project: TestProject) {
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: project.config.env.DATABASE_URL },
    stdio: "pipe",
  });
}
