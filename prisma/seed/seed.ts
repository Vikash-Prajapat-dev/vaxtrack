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
 * so that a real clinic register is never filled with fake records.
 */
import { Prisma, PrismaClient } from "@prisma/client";
import { toDbDate, todayInKolkata, addDays } from "../../src/lib/dates";
import { doseKey, parseScheduleFile, type ScheduleFile } from "../../src/lib/schedule-file";
import { defaultSettings } from "../../src/lib/settings";
import { createUserSchema } from "../../src/lib/validation";
import { hashPassword } from "../../src/server/password";
import { buildDemoChildren } from "./demo-data";
import raw from "./schedule.json";

const db = new PrismaClient();

async function seedClinic(tx: Prisma.TransactionClient) {
  if ((await tx.clinic.count()) > 0) return;
  await tx.clinic.create({
    data: {
      name: "Demo Clinic",
      address: "Set the address in the clinic profile",
      phone: "0000000000",
      settings: { ...defaultSettings },
    },
  });
  console.log("Created clinic profile.");
}

/** The first admin, who then adds everyone else in the app. */
async function seedAdmin(tx: Prisma.TransactionClient) {
  if ((await tx.user.count({ where: { role: "ADMIN" } })) > 0) return;
  const { ADMIN_PHONE, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!ADMIN_PHONE || !ADMIN_PASSWORD) {
    console.log("No admin yet: set ADMIN_PHONE and ADMIN_PASSWORD, then seed again.");
    return;
  }
  const admin = createUserSchema.safeParse({
    name: ADMIN_NAME || "Admin",
    phone: ADMIN_PHONE,
    password: ADMIN_PASSWORD,
    role: "ADMIN",
  });
  if (!admin.success) {
    throw new Error(`Admin not created: ${admin.error.issues.map((i) => i.message).join("; ")}`);
  }
  const { password, ...data } = admin.data;
  await tx.user.create({ data: { ...data, passwordHash: await hashPassword(password) } });
  console.log("Created the first admin.");
}

async function seedSchedule(tx: Prisma.TransactionClient, file: ScheduleFile) {
  if ((await tx.scheduleRow.count()) > 0) {
    console.log("Schedule already loaded; left unchanged.");
    return;
  }
  const vaccineIds = new Map<string, string>();
  for (const { code, ...rest } of file.vaccines) {
    const vaccine = await tx.vaccine.upsert({
      where: { code },
      update: {},
      create: { code, ...rest },
    });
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
  console.log(`Loaded schedule ${file.version}: ${file.rows.length} rows.`);
}

async function seedDemoData(tx: Prisma.TransactionClient, file: ScheduleFile) {
  if ((await tx.child.count({ where: { regNo: { startsWith: "DEMO-" } } })) > 0) {
    console.log("Demo children already present; left unchanged.");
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
    const batch = await tx.batch.upsert({
      where: { vaccineId_batchNo: { vaccineId: vaccine.id, batchNo: `DEMO-${vaccine.code}` } },
      update: {},
      create: {
        vaccineId: vaccine.id,
        batchNo: `DEMO-${vaccine.code}`,
        expiry: toDbDate(addDays(today, 365)),
        // Enough to cover the demo doses, with some left in stock.
        qtyReceived: (dosesByVaccine.get(vaccine.id) ?? 0) + 40,
      },
    });
    batchByVaccine.set(vaccine.id, batch.id);
  }

  for (const child of children) {
    const doses = child.doses.flatMap((dose) => {
      const row = rowByKey.get(dose.key);
      if (!row) return []; // the loaded schedule was changed and no longer has this dose
      return [
        {
          scheduleRowId: row.id,
          givenOn: toDbDate(dose.givenOn),
          batchId: batchByVaccine.get(row.vaccineId) ?? null,
          site: row.vaccine.route === "Oral" ? "Oral" : "Left thigh",
          givenById: nurse.id,
        },
      ];
    });
    await tx.child.create({
      data: {
        regNo: child.regNo,
        name: child.name,
        sex: child.sex,
        dob: toDbDate(child.dob),
        guardianName: child.guardianName,
        guardianPhone: child.guardianPhone,
        area: child.area,
        consentAt: new Date(),
        consentNoticeVersion: "demo",
        doses: { create: doses },
      },
    });
  }
  console.log(`Created ${children.length} invented demo children.`);
}

async function main() {
  const file = parseScheduleFile(raw);
  const demo = process.env.SEED_DEMO_DATA === "true" || process.env.DEMO_MODE === "true";

  await db.$transaction(
    async (tx) => {
      await seedClinic(tx);
      await seedAdmin(tx);
      await seedSchedule(tx, file);
      if (demo) await seedDemoData(tx, file);
      else console.log("No demo children (set SEED_DEMO_DATA=true to add them).");
    },
    { timeout: 120_000 },
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
