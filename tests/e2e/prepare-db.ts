// Creates and refills the end-to-end database before the app starts.
// It empties the database, so it refuses any name that does not end in _test.
import { PrismaClient } from "@prisma/client";
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { hashPassword } from "../../src/server/password";
import { seedDatabase } from "../../src/server/seed";
import { ACCOUNTS, PASSWORD } from "./accounts";

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (!url.pathname.endsWith("_test")) throw new Error("The test database name must end in _test");
  if (process.env.E2E_CLOCK_FILE) rmSync(process.env.E2E_CLOCK_FILE, { force: true });

  execSync("npx prisma migrate deploy", { stdio: "inherit" });

  const db = new PrismaClient();
  try {
    await db.$executeRaw`TRUNCATE "audit_log", "call_log", "adverse_event", "dose", "wastage",
      "batch", "schedule_row", "vaccine", "child", "user", "clinic" CASCADE`;
    // Clinic, schedule, batches and the invented children.
    await seedDatabase(db, { demo: false, sample: true });
    const passwordHash = await hashPassword(PASSWORD);
    await db.user.createMany({
      data: Object.values(ACCOUNTS).map((account) => ({ ...account, passwordHash })),
    });
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
