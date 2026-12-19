import type { PrismaClient, Prisma } from "@prisma/client";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { csvToScheduleRows, diffSchedule, type ScheduleDiff } from "@/lib/schedule-csv";
import { doseKey, parseScheduleFile, type ScheduleFile, type ScheduleFileRow } from "@/lib/schedule-file";
import { audit } from "./audit";
import { ApiError } from "./errors";

type Db = PrismaClient | Prisma.TransactionClient;

/** The loaded schedule in the same shape as the seed file, ordered by age. */
export async function currentSchedule(db: Db): Promise<ScheduleFileRow[]> {
  const rows = await db.scheduleRow.findMany({
    include: { vaccine: true, requiresDose: { include: { vaccine: true } } },
    orderBy: [{ earliestDays: "asc" }, { vaccine: { code: "asc" } }, { doseNo: "asc" }],
  });
  return rows.map((r) => ({
    vaccine: r.vaccine.code,
    dose: r.doseNo,
    earliestDays: r.earliestDays,
    recommendedDays: r.recommendedDays,
    latestDays: r.latestDays,
    minGapDays: r.minGapDays,
    requires: r.requiresDose
      ? { vaccine: r.requiresDose.vaccine.code, dose: r.requiresDose.doseNo }
      : null,
    active: r.active,
  }));
}

export async function readSeedSchedule(): Promise<unknown> {
  const file = path.join(process.cwd(), "prisma", "seed", "schedule.json");
  return JSON.parse(await readFile(file, "utf8"));
}

type ImportSource = { source: "seed" } | { source: "csv"; csv: string };

async function loadFile(db: Db, input: ImportSource): Promise<ScheduleFile> {
  try {
    if (input.source === "seed") return parseScheduleFile(await readSeedSchedule());
    // A CSV names vaccines by code; they must already exist.
    const vaccines = await db.vaccine.findMany();
    return parseScheduleFile({
      version: "csv",
      vaccines: vaccines.map(({ code, name, route }) => ({ code, name, route })),
      rows: csvToScheduleRows(input.csv),
    });
  } catch (error) {
    throw new ApiError(400, "INVALID_SCHEDULE", (error as Error).message);
  }
}

export interface ImportResult {
  applied: boolean;
  newVaccines: string[];
  diff: ScheduleDiff;
}

/**
 * With apply=false, only reports what would change. Rows are updated in place
 * or switched off, never deleted, because recorded doses point at them.
 */
export async function importSchedule(
  db: PrismaClient,
  actor: { id: string; ip: string | null },
  input: ImportSource & { apply: boolean },
): Promise<ImportResult> {
  return db.$transaction(
    async (tx) => {
      const file = await loadFile(tx, input);
      const existing = new Set((await tx.vaccine.findMany()).map((v) => v.code));
      const newVaccines = file.vaccines.filter((v) => !existing.has(v.code));
      const diff = diffSchedule(await currentSchedule(tx), file.rows);
      const result = { applied: input.apply, newVaccines: newVaccines.map((v) => v.code), diff };
      if (!input.apply) return result;

      for (const vaccine of newVaccines) await tx.vaccine.create({ data: vaccine });
      const vaccineIds = new Map((await tx.vaccine.findMany()).map((v) => [v.code, v.id]));

      const rowIds = new Map<string, string>();
      for (const row of await tx.scheduleRow.findMany({ include: { vaccine: true } })) {
        rowIds.set(doseKey({ vaccine: row.vaccine.code, dose: row.doseNo }), row.id);
      }

      // Ordered by earliest age, so a required row always exists first.
      for (const row of [...file.rows].sort((a, b) => a.earliestDays - b.earliestDays)) {
        const data = {
          earliestDays: row.earliestDays,
          recommendedDays: row.recommendedDays,
          latestDays: row.latestDays,
          minGapDays: row.minGapDays,
          requiresDoseId: row.requires ? rowIds.get(doseKey(row.requires))! : null,
          active: row.active,
        };
        const vaccineId = vaccineIds.get(row.vaccine)!;
        const saved = await tx.scheduleRow.upsert({
          where: { vaccineId_doseNo: { vaccineId, doseNo: row.dose } },
          update: data,
          create: { ...data, vaccineId, doseNo: row.dose },
        });
        rowIds.set(doseKey(row), saved.id);
      }

      const off = new Set(diff.deactivated);
      for (const [key, id] of rowIds) {
        if (off.has(key)) await tx.scheduleRow.update({ where: { id }, data: { active: false } });
      }

      await audit(tx, {
        actorUserId: actor.id,
        action: "schedule.import",
        entity: "schedule",
        ip: actor.ip,
        meta: { source: input.source, version: file.version, ...result } as unknown as Prisma.InputJsonValue,
      });
      return result;
    },
    { isolationLevel: "Serializable", timeout: 30_000 },
  );
}
