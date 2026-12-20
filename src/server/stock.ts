import type { PrismaClient } from "@prisma/client";
import { todayInKolkata, toDbDate } from "@/lib/dates";
import { readSettings } from "@/lib/settings";
import { expiryState, lowStockVaccines, remaining } from "@/lib/stock";
import type { z } from "zod";
import type { createBatchSchema, wastageSchema } from "@/lib/validation";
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

/** Doses thrown away. They leave stock and are logged with the reason. */
export async function recordWastage(
  db: PrismaClient,
  actor: { id: string; ip: string | null },
  batchId: string,
  input: z.infer<typeof wastageSchema>,
) {
  // Serializable, so two entries at once cannot throw away the same doses.
  return db.$transaction(
    async (tx) => {
      const batch = await tx.batch.findUnique({
        where: { id: batchId },
        include: {
          _count: { select: { doses: { where: { correction: { is: null }, cancelled: false } } } },
        },
      });
      if (!batch) throw new ApiError(404, "NOT_FOUND", "Batch not found");
      const left = batch.qtyReceived - batch.qtyWasted - batch._count.doses;
      if (input.qty > left) {
        throw new ApiError(409, "NOT_ENOUGH_STOCK", "That is more than the batch has left");
      }

      const entry = await tx.wastage.create({
        data: { ...input, note: input.note || null, batchId, recordedById: actor.id },
      });
      await tx.batch.update({ where: { id: batchId }, data: { qtyWasted: { increment: input.qty } } });
      await audit(tx, {
        actorUserId: actor.id,
        action: "batch.wastage",
        entity: "batch",
        entityId: batchId,
        ip: actor.ip,
        meta: { qty: input.qty, reason: input.reason },
      });
      return { id: entry.id };
    },
    { isolationLevel: "Serializable" },
  );
}

export async function recentWastage(db: PrismaClient) {
  return db.wastage.findMany({
    include: { batch: { include: { vaccine: true } }, recordedBy: { select: { name: true } } },
    orderBy: { at: "desc" },
    take: 20,
  });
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
