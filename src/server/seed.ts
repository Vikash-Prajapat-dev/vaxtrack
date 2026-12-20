// Fills an empty database, and resets the public demo. Relative imports, because
// prisma/seed/seed.ts runs this outside Next.js.
//
// Verify every row against the current Ministry of Health and Family Welfare
// Universal Immunisation Programme schedule before clinical use.
import { Prisma, type PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { buildDemoChildren } from "../../prisma/seed/demo-data";
import raw from "../../prisma/seed/schedule.json";
import { addDays, toDbDate, todayInKolkata } from "../lib/dates";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../lib/demo";
import { doseKey, parseScheduleFile, type ScheduleFile } from "../lib/schedule-file";
import { defaultSettings } from "../lib/settings";
import { createUserSchema } from "../lib/validation";
import { hashPassword } from "./password";

type Tx = Prisma.TransactionClient;

export interface SeedOptions {
  /** The public demo: fixed sign-ins and invented children. */
  demo: boolean;
  /** Invented children only, for trying the app out. */
  sample: boolean;
  admin?: { name?: string; phone?: string; password?: string };
  log?: (message: string) => void;
}

/** Written when a demo database is first filled. Reset refuses without it. */
const DEMO_MARKER = "demo.init";

async function seedClinic(tx: Tx, options: SeedOptions) {
  if ((await tx.clinic.count()) > 0) return;
  await tx.clinic.create({
    data: {
      name: "Demo Clinic",
      address: options.demo ? "Ward 1, Demo Town" : "Set the address in the clinic profile",
      phone: "0000000000",
      settings: { ...defaultSettings },
    },
  });
  options.log?.("Created clinic profile.");
}

/** The first admin, who then adds everyone else in the app. */
async function seedAdmin(tx: Tx, options: SeedOptions) {
  if ((await tx.user.count({ where: { role: "ADMIN" } })) > 0) return;
  const { phone, password, name } = options.admin ?? {};
  if (!phone || !password) {
    options.log?.("No admin yet: set ADMIN_PHONE and ADMIN_PASSWORD, then seed again.");
    return;
  }
  const admin = createUserSchema.safeParse({ name: name || "Admin", phone, password, role: "ADMIN" });
  if (!admin.success) {
    throw new Error(`Admin not created: ${admin.error.issues.map((i) => i.message).join("; ")}`);
  }
  const { password: plain, ...data } = admin.data;
  await tx.user.create({ data: { ...data, passwordHash: await hashPassword(plain) } });
  options.log?.("Created the first admin.");
}

async function seedDemoAccounts(tx: Tx) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  for (const account of DEMO_ACCOUNTS) {
    await tx.user.upsert({
      where: { phone: account.phone },
      update: {},
      create: { ...account, passwordHash },
    });
  }
}

async function seedSchedule(tx: Tx, file: ScheduleFile, options: SeedOptions) {
  if ((await tx.scheduleRow.count()) > 0) {
    options.log?.("Schedule already loaded; left unchanged.");
    return;
  }
  const vaccineIds = new Map<string, string>();
  for (const { code, ...rest } of file.vaccines) {
    const vaccine = await tx.vaccine.upsert({ where: { code }, update: {}, create: { code, ...rest } });
    vaccineIds.set(code, vaccine.id);
  }
  // Ordered by earliest age, so a required row is always created first.
  const rowIds = new Map<string, string>();
  for (const row of [...file.rows].sort((a, b) => a.earliestDays - b.earliestDays)) {
    const created = await tx.scheduleRow.create({
      data: {
        vaccineId: vaccineIds.get(row.vaccine)!,
        doseNo: row.dose,
        earliestDays: row.earliestDays,
        recommendedDays: row.recommendedDays,
        latestDays: row.latestDays,
        minGapDays: row.minGapDays,
        requiresDoseId: row.requires ? rowIds.get(doseKey(row.requires))! : null,
        active: row.active,
      },
    });
    rowIds.set(doseKey(row), created.id);
  }
  options.log?.(`Loaded schedule ${file.version}: ${file.rows.length} rows.`);
}

async function seedChildren(tx: Tx, file: ScheduleFile, options: SeedOptions) {
  if ((await tx.child.count({ where: { regNo: { startsWith: "DEMO-" } } })) > 0) {
    options.log?.("Demo children already present; left unchanged.");
    return;
  }
  const today = todayInKolkata();

  // Owns the demo doses. Inactive and with no valid password hash: cannot log in.
  const nurse = await tx.user.upsert({
    where: { phone: "0000000000" },
    update: {},
    create: {
      name: "Demo Nurse",
      phone: "0000000000",
      passwordHash: "!no-login",
      role: "NURSE",
      active: false,
    },
  });

  const rows = await tx.scheduleRow.findMany({ include: { vaccine: true } });
  const rowByKey = new Map(rows.map((r) => [doseKey({ vaccine: r.vaccine.code, dose: r.doseNo }), r]));

  const children = buildDemoChildren(file.rows, today);
  const dosesByVaccine = new Map<string, number>();
  for (const dose of children.flatMap((c) => c.doses)) {
    const id = rowByKey.get(dose.key)?.vaccineId;
    if (id) dosesByVaccine.set(id, (dosesByVaccine.get(id) ?? 0) + 1);
  }

  const batchByVaccine = new Map<string, string>();
  for (const vaccine of await tx.vaccine.findMany()) {
    const batchNo = `DEMO-${vaccine.code}`;
    const batch = await tx.batch.upsert({
      where: { vaccineId_batchNo: { vaccineId: vaccine.id, batchNo } },
      update: {},
      create: {
        vaccineId: vaccine.id,
        batchNo,
        expiry: toDbDate(addDays(today, 365)),
        // Enough to cover the demo doses, with some left in stock.
        qtyReceived: (dosesByVaccine.get(vaccine.id) ?? 0) + 40,
      },
    });
    batchByVaccine.set(vaccine.id, batch.id);
  }

  // Two bulk inserts: a hosted database is a long way from the app.
  const withIds = children.map((child) => ({ ...child, id: randomUUID() }));
  await tx.child.createMany({
    data: withIds.map((child) => ({
      id: child.id,
      regNo: child.regNo,
      name: child.name,
      sex: child.sex,
      dob: toDbDate(child.dob),
      guardianName: child.guardianName,
      guardianPhone: child.guardianPhone,
      area: child.area,
      consentAt: new Date(),
      consentNoticeVersion: "demo",
    })),
  });
  await tx.dose.createMany({
    data: withIds.flatMap((child) =>
      child.doses.flatMap((dose) => {
        const row = rowByKey.get(dose.key);
        if (!row) return []; // the loaded schedule was changed and no longer has this dose
        return [
          {
            childId: child.id,
            scheduleRowId: row.id,
            givenOn: toDbDate(dose.givenOn),
            batchId: batchByVaccine.get(row.vaccineId) ?? null,
            site: row.vaccine.route === "Oral" ? "Oral" : "Left thigh",
            givenById: nurse.id,
          },
        ];
      }),
    ),
  });
  options.log?.(`Created ${children.length} invented demo children.`);
}

async function seedWithin(tx: Tx, options: SeedOptions) {
  const file = parseScheduleFile(raw);
  const marked = (await tx.auditLog.count({ where: { action: DEMO_MARKER } })) > 0;
  if (options.demo && !marked && (await tx.user.count()) + (await tx.child.count()) > 0) {
    throw new Error("This database already holds a register. Demo mode needs an empty database.");
  }

  await seedClinic(tx, options);
  if (options.demo) await seedDemoAccounts(tx);
  else await seedAdmin(tx, options);
  await seedSchedule(tx, file, options);
  if (options.demo || options.sample) await seedChildren(tx, file, options);
  else options.log?.("No demo children (set SEED_DEMO_DATA=true to add them).");

  if (options.demo && !marked) {
    await tx.auditLog.create({ data: { action: DEMO_MARKER, entity: "database" } });
  }
}

/** Safe to run again: it only fills in what is missing. */
export async function seedDatabase(db: PrismaClient, options: SeedOptions): Promise<void> {
  await db.$transaction((tx) => seedWithin(tx, options), { timeout: 120_000 });
}

/**
 * Empties a demo database and fills it again. Returns false, touching nothing,
 * for any database that was not set up as a demo from the start.
 */
export async function resetDemo(db: PrismaClient): Promise<boolean> {
  return db.$transaction(
    async (tx) => {
      if ((await tx.auditLog.count({ where: { action: DEMO_MARKER } })) === 0) return false;
      await tx.$executeRaw`TRUNCATE "audit_log", "call_log", "adverse_event", "dose", "wastage",
        "batch", "schedule_row", "vaccine", "child", "user", "clinic" CASCADE`;
      await tx.$executeRaw`ALTER SEQUENCE child_reg_no_seq RESTART WITH 1`;
      await seedWithin(tx, { demo: true, sample: true });
      return true;
    },
    { timeout: 55_000 },
  );
}
