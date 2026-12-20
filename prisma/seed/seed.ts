/**
 * VaxTrack seed.
 *
 * Verify every row against the current Ministry of Health and Family Welfare
 * Universal Immunisation Programme schedule before clinical use.
 *
 * Safe to run again: it only fills in what is missing and never overwrites a
 * schedule or clinic profile that already exists.
 *
 * Invented children are added only when SEED_DEMO_DATA=true or DEMO_MODE=true,
 * so that a real clinic register is never filled with fake records. DEMO_MODE
 * also creates the published demo sign-ins, and needs an empty database.
 */
import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../../src/server/seed";

const db = new PrismaClient();
const { DEMO_MODE, SEED_DEMO_DATA, ADMIN_NAME, ADMIN_PHONE, ADMIN_PASSWORD } = process.env;

seedDatabase(db, {
  demo: DEMO_MODE === "true",
  sample: SEED_DEMO_DATA === "true",
  admin: { name: ADMIN_NAME, phone: ADMIN_PHONE, password: ADMIN_PASSWORD },
  log: (message) => console.log(message),
})
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
