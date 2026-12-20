// Calls to guardians. A call log entry is added, never edited.
import type { PrismaClient } from "@prisma/client";
import type { z } from "zod";
import { toDbDate, todayInKolkata } from "@/lib/dates";
import type { callSchema } from "@/lib/validation";
import { audit } from "./audit";
import type { Actor } from "./children";
import { ApiError } from "./errors";

export async function recordCall(
  db: PrismaClient,
  actor: Actor,
  input: z.infer<typeof callSchema>,
  today: string = todayInKolkata(),
) {
  if (input.nextFollowUp && input.nextFollowUp < today) {
    throw new ApiError(400, "DATE_IN_PAST", "The follow-up date is in the past");
  }
  return db.$transaction(async (tx) => {
    const child = await tx.child.findUnique({ where: { id: input.childId } });
    if (!child) throw new ApiError(404, "NOT_FOUND", "Child not found");
    // Includes opted-out children, who must not be contacted.
    if (child.status !== "ACTIVE") {
      throw new ApiError(409, "CHILD_NOT_ACTIVE", "This child is not on the call list");
    }
    const call = await tx.callLog.create({
      data: {
        childId: child.id,
        calledById: actor.id,
        // The app's clock, which also decides "today" for the call list.
        at: new Date(),
        outcome: input.outcome,
        nextFollowUp: input.nextFollowUp ? toDbDate(input.nextFollowUp) : null,
        note: input.note || null,
      },
    });
    if (input.outcome === "MOVED_AWAY") {
      await tx.child.update({ where: { id: child.id }, data: { status: "MOVED" } });
    }
    await audit(tx, {
      actorUserId: actor.id,
      action: "call.create",
      entity: "child",
      entityId: child.id,
      ip: actor.ip,
      meta: {
        outcome: input.outcome,
        ...(input.outcome === "MOVED_AWAY" && { status: { from: child.status, to: "MOVED" } }),
      },
    });
    return { id: call.id };
  });
}

/** Newest first. */
export async function childCalls(db: PrismaClient, childId: string) {
  const calls = await db.callLog.findMany({
    where: { childId },
    include: { calledBy: { select: { name: true } } },
    orderBy: { at: "desc" },
    take: 20,
  });
  return calls.map((c) => ({
    id: c.id,
    on: todayInKolkata(c.at),
    outcome: c.outcome,
    nextFollowUp: c.nextFollowUp?.toISOString().slice(0, 10) ?? null,
    note: c.note,
    calledBy: c.calledBy.name,
  }));
}
