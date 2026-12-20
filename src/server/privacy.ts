// Data requests and retention. A child's record is never deleted: anonymising
// removes what identifies the family and keeps the vaccination history.
import type { PrismaClient } from "@prisma/client";
import type { z } from "zod";
import { todayInKolkata, toDbDate } from "@/lib/dates";
import type { anonymiseSchema } from "@/lib/validation";
import { audit } from "./audit";
import { ApiError } from "./errors";

type Actor = { id: string; ip: string | null };

export function retentionYears(value: string | undefined = process.env.RETENTION_YEARS): number {
  const years = Number(value);
  return Number.isInteger(years) && years >= 1 ? years : 10;
}

/** Everything held about one child, for the guardian who asks for it. */
export async function exportChild(db: PrismaClient, actor: Actor, childId: string) {
  const child = await db.child.findUnique({
    where: { id: childId },
    include: {
      doses: {
        include: {
          scheduleRow: { include: { vaccine: true } },
          batch: true,
          givenBy: { select: { name: true } },
          adverseEvents: true,
        },
        orderBy: { createdAt: "asc" },
      },
      calls: { orderBy: { at: "asc" } },
    },
  });
  if (!child) throw new ApiError(404, "NOT_FOUND", "Child not found");
  await audit(db, {
    actorUserId: actor.id,
    action: "child.export",
    entity: "child",
    entityId: childId,
    ip: actor.ip,
  });

  const day = (date: Date) => date.toISOString().slice(0, 10);
  const { doses, calls, id: _id, ...details } = child;
  return {
    exportedAt: new Date().toISOString(),
    child: { ...details, dob: day(details.dob) },
    // Includes entries that were later corrected, each naming what it replaced.
    doses: doses.map((d) => ({
      id: d.id,
      vaccine: d.scheduleRow.vaccine.name,
      doseNo: d.scheduleRow.doseNo,
      givenOn: day(d.givenOn),
      batchNo: d.batch?.batchNo ?? null,
      site: d.site,
      givenBy: d.givenBy.name,
      givenElsewhere: d.givenElsewhere,
      notes: d.notes,
      correctsDoseId: d.correctsDoseId,
      correctionReason: d.correctionReason,
      cancelled: d.cancelled,
      reactions: d.adverseEvents.map((e) => ({
        description: e.description,
        severity: e.severity,
        at: e.at,
      })),
    })),
    calls: calls.map((c) => ({
      at: c.at,
      outcome: c.outcome,
      nextFollowUp: c.nextFollowUp ? day(c.nextFollowUp) : null,
      note: c.note,
    })),
  };
}

export interface RetentionChild {
  id: string;
  regNo: string;
  name: string;
  reason: "OPTED_OUT" | "OLD";
  lastActivity: string;
}

/** Records that may be anonymised: opted out, or untouched for the period. */
export async function retentionList(db: PrismaClient, today: string = todayInKolkata()) {
  const years = retentionYears();
  const cutoff = `${Number(today.slice(0, 4)) - years}${today.slice(4)}`;
  const rows = await db.$queryRaw<
    { id: string; reg_no: string; name: string; status: string; last: string }[]
  >`
    SELECT * FROM (
      SELECT c.id, c.reg_no, c.name, c.status::text AS status,
        GREATEST(
          c.created_at,
          (SELECT max(d.created_at) FROM dose d WHERE d.child_id = c.id),
          (SELECT max(d.given_on)::timestamp FROM dose d WHERE d.child_id = c.id),
          (SELECT max(l.at) FROM call_log l WHERE l.child_id = c.id)
        )::date::text AS last
      FROM child c WHERE NOT c.anonymised
    ) x
    WHERE status = 'OPTED_OUT' OR last < ${cutoff}
    ORDER BY last, reg_no`;
  return {
    years,
    children: rows.map(
      (r): RetentionChild => ({
        id: r.id,
        regNo: r.reg_no,
        name: r.name,
        reason: r.status === "OPTED_OUT" ? "OPTED_OUT" : "OLD",
        lastActivity: r.last,
      }),
    ),
  };
}

export async function anonymiseChild(
  db: PrismaClient,
  actor: Actor,
  input: z.infer<typeof anonymiseSchema>,
  today: string = todayInKolkata(),
) {
  const { children } = await retentionList(db, today);
  const found = children.find((c) => c.id === input.childId);
  if (!found) {
    throw new ApiError(409, "NOT_ELIGIBLE", "This record cannot be anonymised yet");
  }
  if (input.confirmRegNo.trim().toUpperCase() !== found.regNo.toUpperCase()) {
    throw new ApiError(400, "CONFIRM_MISMATCH", "Type the registration number exactly");
  }

  return db.$transaction(async (tx) => {
    const child = await tx.child.findUniqueOrThrow({ where: { id: input.childId } });
    await tx.child.update({
      where: { id: child.id },
      data: {
        name: "Removed",
        guardianName: "",
        guardianPhone: "",
        area: "",
        abhaNumber: null,
        birthWeightGrams: null,
        // The month is enough for age figures.
        dob: toDbDate(`${child.dob.toISOString().slice(0, 7)}-01`),
        status: "OPTED_OUT",
        anonymised: true,
      },
    });
    await tx.callLog.updateMany({ where: { childId: child.id }, data: { note: null } });
    await audit(tx, {
      actorUserId: actor.id,
      action: "child.anonymise",
      entity: "child",
      entityId: child.id,
      ip: actor.ip,
      meta: { reason: found.reason },
    });
    return { id: child.id };
  });
}
