// Recording doses. The dose table is append-only: a mistake is fixed by a new
// row that points at the wrong one (or cancels it), with a reason.
import type { Prisma, PrismaClient } from "@prisma/client";
import type { z } from "zod";
import { toDbDate, todayInKolkata } from "@/lib/dates";
import {
  assessDoses,
  catchUp,
  isValidDose,
  timeline,
  type DoseIssue,
  type GivenDose,
  type ScheduleRule,
} from "@/lib/schedule";
import { readSettings } from "@/lib/settings";
import type { adverseEventSchema, correctDoseSchema, recordDoseSchema } from "@/lib/validation";
import { audit } from "./audit";
import type { Actor } from "./children";
import { ApiError } from "./errors";

type Db = PrismaClient | Prisma.TransactionClient;
type DoseInput = z.infer<typeof recordDoseSchema>;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export async function loadRows(db: Db) {
  return db.scheduleRow.findMany({ include: { vaccine: true } });
}

export type Row = Awaited<ReturnType<typeof loadRows>>[number];

export const toRule = (row: Row): ScheduleRule => ({
  id: row.id,
  earliestDays: row.earliestDays,
  recommendedDays: row.recommendedDays,
  latestDays: row.latestDays,
  minGapDays: row.minGapDays,
  requiresId: row.requiresDoseId,
  active: row.active,
});

const toGiven = (dose: { id: string; scheduleRowId: string; givenOn: Date }): GivenDose => ({
  id: dose.id,
  rowId: dose.scheduleRowId,
  givenOn: isoDay(dose.givenOn),
});

const rowInfo = (row: Row) => ({
  id: row.id,
  vaccineId: row.vaccineId,
  vaccineCode: row.vaccine.code,
  vaccineName: row.vaccine.name,
  doseNo: row.doseNo,
  route: row.vaccine.route,
});

/** Every scheduled dose with its status today, computed and never stored. */
export async function childTimeline(db: Db, childId: string, today: string = todayInKolkata()) {
  const child = await db.child.findUnique({ where: { id: childId } });
  if (!child) throw new ApiError(404, "NOT_FOUND", "Child not found");
  const [clinic, rows, doses] = await Promise.all([
    db.clinic.findFirst(),
    loadRows(db),
    db.dose.findMany({
      where: { childId },
      include: {
        batch: true,
        givenBy: { select: { name: true } },
        adverseEvents: { include: { reportedBy: { select: { name: true } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const settings = readSettings(clinic?.settings);
  const dob = isoDay(child.dob);
  const rules = rows.map(toRule);

  const superseded = new Set(doses.flatMap((d) => (d.correctsDoseId ? [d.correctsDoseId] : [])));
  const current = doses.filter((d) => !d.cancelled && !superseded.has(d.id));
  const byId = new Map(doses.map((d) => [d.id, d]));
  const issues = assessDoses(dob, rules, current.map(toGiven), settings.repeatGapDays);

  /** Reactions stay with a dose through its corrections. */
  function eventsFor(doseId: string) {
    const events = [];
    for (let d = byId.get(doseId); d; d = byId.get(d.correctsDoseId ?? "")) {
      events.push(...d.adverseEvents);
    }
    return events
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map((e) => ({
        id: e.id,
        description: e.description,
        severity: e.severity,
        reportedBy: e.reportedBy.name,
        at: e.at.toISOString(),
      }));
  }

  const view = (d: (typeof doses)[number]) => ({
    id: d.id,
    scheduleRowId: d.scheduleRowId,
    givenOn: isoDay(d.givenOn),
    batchId: d.batchId,
    batchNo: d.batch?.batchNo ?? null,
    expiry: d.batch ? isoDay(d.batch.expiry) : null,
    site: d.site,
    notes: d.notes,
    givenElsewhere: d.givenElsewhere,
    givenBy: d.givenBy.name,
  });

  const rowById = new Map(rows.map((r) => [r.id, r]));
  const entries = timeline({
    dob,
    today,
    rules,
    doses: current.map(toGiven),
    graceDays: settings.graceDays,
    repeatGapDays: settings.repeatGapDays,
  }).map((entry) => ({
    ...entry,
    row: rowInfo(rowById.get(entry.rowId)!),
    waitingFor: entry.waitingForRowId ? rowInfo(rowById.get(entry.waitingForRowId)!) : null,
    doses: current
      .filter((d) => d.scheduleRowId === entry.rowId)
      .sort((a, b) => a.givenOn.getTime() - b.givenOn.getTime())
      .map((d) => {
        const found: DoseIssue[] = issues.get(d.id) ?? [];
        return { ...view(d), issues: found, valid: isValidDose(found), events: eventsFor(d.id) };
      }),
  }));

  // What was corrected, so nothing disappears from sight.
  const history = doses
    .filter((d) => d.correctsDoseId)
    .map((d) => {
      const was = byId.get(d.correctsDoseId!)!;
      return {
        id: d.id,
        cancelled: d.cancelled,
        reason: d.correctionReason!,
        at: d.createdAt.toISOString(),
        was: { ...view(was), row: rowInfo(rowById.get(was.scheduleRowId)!) },
      };
    });

  // Offered only once something is late.
  const late = entries.some((e) => e.status === "OVERDUE");
  const plan = late
    ? catchUp({ dob, today, rules, doses: current.map(toGiven), repeatGapDays: settings.repeatGapDays })
    : [];

  return {
    child: { id: child.id, regNo: child.regNo, name: child.name, dob, status: child.status },
    today,
    entries,
    history,
    catchUp: plan.map((step) => ({ ...step, row: rowInfo(rowById.get(step.rowId)!) })),
  };
}

export type ChildTimeline = Awaited<ReturnType<typeof childTimeline>>;

/** Checks a dose about to be written. `replaces` is the entry being corrected. */
async function checkDose(
  tx: Prisma.TransactionClient,
  childId: string,
  input: DoseInput,
  today: string,
  replaces: { id: string; scheduleRowId: string; batchId: string | null } | null,
) {
  const child = await tx.child.findUnique({ where: { id: childId } });
  if (!child) throw new ApiError(404, "NOT_FOUND", "Child not found");
  if (child.status !== "ACTIVE" && !replaces) {
    throw new ApiError(409, "CHILD_NOT_ACTIVE", "Mark the child as active first");
  }
  const dob = isoDay(child.dob);
  if (input.givenOn > today) throw new ApiError(400, "DATE_IN_FUTURE", "That date is in the future");
  if (input.givenOn < dob) {
    throw new ApiError(400, "DATE_BEFORE_BIRTH", "That date is before the child was born");
  }

  const [clinic, rows, current] = await Promise.all([
    tx.clinic.findFirst(),
    loadRows(tx),
    tx.dose.findMany({
      where: {
        childId,
        cancelled: false,
        correction: { is: null },
        ...(replaces && { id: { not: replaces.id } }),
      },
    }),
  ]);
  const settings = readSettings(clinic?.settings);
  const row = rows.find((r) => r.id === input.scheduleRowId);
  if (!row) throw new ApiError(404, "NOT_FOUND", "Scheduled dose not found");
  if (!row.active && row.id !== replaces?.scheduleRowId) {
    throw new ApiError(409, "DOSE_SWITCHED_OFF", "This dose is switched off in the schedule");
  }

  const rules = rows.map(toRule);
  const given = current.map(toGiven);
  const issues = assessDoses(dob, rules, given, settings.repeatGapDays);
  const sameRow = given.filter((d) => d.rowId === row.id);
  if (sameRow.some((d) => d.givenOn === input.givenOn || isValidDose(issues.get(d.id)!))) {
    throw new ApiError(409, "ALREADY_RECORDED", "This dose is already recorded for this child");
  }

  // A dose from the family's card takes nothing from this clinic's stock.
  const batchId = input.givenElsewhere ? null : (input.batchId ?? null);
  let outOfStock = false;
  if (!batchId && !input.givenElsewhere && settings.stockTracking) {
    throw new ApiError(400, "BATCH_REQUIRED", "Choose the batch");
  }
  if (batchId) {
    const batch = await tx.batch.findUnique({
      where: { id: batchId },
      include: {
        _count: { select: { doses: { where: { cancelled: false, correction: { is: null } } } } },
      },
    });
    if (!batch || batch.vaccineId !== row.vaccineId) {
      throw new ApiError(400, "WRONG_BATCH", "That batch is not of this vaccine");
    }
    if (input.givenOn > isoDay(batch.expiry)) {
      throw new ApiError(400, "BATCH_EXPIRED", "That batch had expired on the date given");
    }
    // Recorded even so: the child has had the vaccine, whatever the count says.
    const freed = replaces?.batchId === batchId ? 1 : 0;
    outOfStock =
      settings.stockTracking && batch.qtyReceived - batch.qtyWasted - batch._count.doses + freed <= 0;
  }

  const newId = "new";
  const found = assessDoses(
    dob,
    rules,
    [...given, { id: newId, rowId: row.id, givenOn: input.givenOn }],
    settings.repeatGapDays,
  ).get(newId)!;

  return {
    data: {
      childId,
      scheduleRowId: row.id,
      givenOn: toDbDate(input.givenOn),
      batchId,
      site: input.site,
      notes: input.notes || null,
      givenElsewhere: input.givenElsewhere,
    },
    result: {
      issues: found,
      valid: isValidDose(found),
      warnings: outOfStock ? ["STOCK_NEGATIVE"] : [],
    },
  };
}

// Serializable, so two people saving at once cannot record the same dose twice.
const SERIAL = { isolationLevel: "Serializable", timeout: 30_000 } as const;

export async function recordDose(
  db: PrismaClient,
  actor: Actor,
  childId: string,
  input: DoseInput,
  today: string = todayInKolkata(),
) {
  return db.$transaction(async (tx) => {
    const { data, result } = await checkDose(tx, childId, input, today, null);
    const dose = await tx.dose.create({ data: { ...data, givenById: actor.id } });
    await audit(tx, {
      actorUserId: actor.id,
      action: "dose.create",
      entity: "dose",
      entityId: dose.id,
      ip: actor.ip,
      meta: { issues: result.issues, warnings: result.warnings },
    });
    return { id: dose.id, ...result };
  }, SERIAL);
}

/** The entry that currently stands, or an error if it has been replaced. */
async function currentDose(tx: Prisma.TransactionClient, doseId: string) {
  const dose = await tx.dose.findUnique({ where: { id: doseId }, include: { correction: true } });
  if (!dose) throw new ApiError(404, "NOT_FOUND", "Dose not found");
  if (dose.correction || dose.cancelled) {
    throw new ApiError(409, "ALREADY_CORRECTED", "This entry has already been corrected");
  }
  return dose;
}

export async function correctDose(
  db: PrismaClient,
  actor: Actor,
  doseId: string,
  input: z.infer<typeof correctDoseSchema>,
  today: string = todayInKolkata(),
) {
  return db.$transaction(async (tx) => {
    const old = await currentDose(tx, doseId);
    const checked = input.cancel ? null : await checkDose(tx, old.childId, input, today, old);
    const data = checked?.data ?? {
      childId: old.childId,
      scheduleRowId: old.scheduleRowId,
      givenOn: old.givenOn,
      batchId: old.batchId,
      site: old.site,
      notes: old.notes,
      givenElsewhere: old.givenElsewhere,
    };
    const dose = await tx.dose.create({
      data: {
        ...data,
        givenById: old.givenById, // who gave it; who corrected it is in the audit log
        correctsDoseId: old.id,
        correctionReason: input.reason,
        cancelled: input.cancel,
      },
    });
    await audit(tx, {
      actorUserId: actor.id,
      action: input.cancel ? "dose.cancel" : "dose.correct",
      entity: "dose",
      entityId: dose.id,
      ip: actor.ip,
      meta: { corrects: old.id },
    });
    return { id: dose.id, ...(checked?.result ?? { issues: [], valid: true, warnings: [] }) };
  }, SERIAL);
}

export async function addAdverseEvent(
  db: PrismaClient,
  actor: Actor,
  doseId: string,
  input: z.infer<typeof adverseEventSchema>,
) {
  return db.$transaction(async (tx) => {
    const dose = await currentDose(tx, doseId);
    const event = await tx.adverseEvent.create({
      data: { ...input, doseId: dose.id, reportedById: actor.id },
    });
    await audit(tx, {
      actorUserId: actor.id,
      action: "adverse_event.create",
      entity: "adverse_event",
      entityId: event.id,
      ip: actor.ip,
      meta: { severity: input.severity },
    });
    return { id: event.id };
  });
}

/** For the doctor: reactions reported in the last 30 days. */
export async function recentAdverseEvents(db: PrismaClient, now: Date = new Date()) {
  const events = await db.adverseEvent.findMany({
    where: {
      at: { gte: new Date(now.getTime() - 30 * 86_400_000) },
      dose: { child: { status: { not: "OPTED_OUT" } } },
    },
    include: { dose: { include: { child: true, scheduleRow: { include: { vaccine: true } } } } },
    orderBy: { at: "desc" },
    take: 20,
  });
  return events.map((e) => ({
    id: e.id,
    childId: e.dose.childId,
    childName: e.dose.child.name,
    vaccineName: e.dose.scheduleRow.vaccine.name,
    severity: e.severity,
    description: e.description,
    on: todayInKolkata(e.at),
  }));
}
