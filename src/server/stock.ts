import type { PrismaClient } from "@prisma/client";
import { todayInKolkata, toDbDate } from "@/lib/dates";
import { readSettings } from "@/lib/settings";
import { expiryState, lowStockVaccines, remaining } from "@/lib/stock";
import type { z } from "zod";
import type { createBatchSchema } from "@/lib/validation";
import { audit } from "./audit";
import { ApiError } from "./errors";

export async function stockList(db: PrismaClient, today: string = todayInKolkata()) {
  const [clinic, batches, vaccines] = await Promise.all([
    db.clinic.findFirst(),
    db.batch.findMany({
      include: {
        vaccine: true,
        // A corrected or cancelled entry no longer counts against the batch.
        _count: { select: { doses: { where: { correction: { is: null }, cancelled: false } } } },
      },
      orderBy: [{ vaccine: { code: "asc" } }, { expiry: "asc" }],
    }),
    db.vaccine.findMany({
      where: { scheduleRows: { some: { active: true } } },
      orderBy: { code: "asc" },
    }),
  ]);
  const settings = readSettings(clinic?.settings);

  const stock = batches.map((b) => ({
    id: b.id,
    vaccineId: b.vaccineId,
    vaccineCode: b.vaccine.code,
    vaccineName: b.vaccine.name,
    batchNo: b.batchNo,
    expiry: b.expiry.toISOString().slice(0, 10),
    qtyReceived: b.qtyReceived,
    qtyWasted: b.qtyWasted,
    used: b._count.doses,
  }));

  const names = new Map(vaccines.map((v) => [v.id, v.name]));
  return {
    tracking: settings.stockTracking,
    batches: stock.map((b) => ({
      ...b,
      remaining: remaining(b),
      expiryState: expiryState(b.expiry, today, settings.nearExpiryDays),
    })),
    lowStock: settings.stockTracking
      ? lowStockVaccines([...names.keys()], stock, today, settings.lowStockThreshold).map((v) => ({
          ...v,
          vaccineName: names.get(v.vaccineId)!,
        }))
      : [],
  };
}

export async function addBatch(
  db: PrismaClient,
  actor: { id: string; ip: string | null },
  input: z.infer<typeof createBatchSchema>,
  today: string = todayInKolkata(),
) {
  if (input.expiry < today) {
    throw new ApiError(400, "BATCH_EXPIRED", "This batch has already expired");
  }
  const vaccine = await db.vaccine.findUnique({ where: { id: input.vaccineId } });
  if (!vaccine) throw new ApiError(404, "NOT_FOUND", "Vaccine not found");

  const batch = await db.batch.create({ data: { ...input, expiry: toDbDate(input.expiry) } });
  await audit(db, {
    actorUserId: actor.id,
    action: "batch.create",
    entity: "batch",
    entityId: batch.id,
    ip: actor.ip,
    meta: input,
  });
  return batch;
}
