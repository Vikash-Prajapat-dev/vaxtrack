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
      settings: { graceDays: 7, stockTracking: true },
    },
  });
  console.log("Created clinic profile.");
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

  const batchByVaccine = new Map<string, string>();
  for (const vaccine of await tx.vaccine.findMany()) {
    const batch = await tx.batch.upsert({
      where: { vaccineId_batchNo: { vaccineId: vaccine.id, batchNo: `DEMO-${vaccine.code}` } },
      update: {},
      create: {
        vaccineId: vaccine.id,
        batchNo: `DEMO-${vaccine.code}`,
        expiry: toDbDate(addDays(today, 365)),
        qtyReceived: 200,
      },
    });
    batchByVaccine.set(vaccine.id, batch.id);
  }

  const children = buildDemoChildren(file.rows, today);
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
