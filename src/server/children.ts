// The child register. Records are never deleted: a child's status changes.
import type { ChildStatus, Prisma, PrismaClient, Role } from "@prisma/client";
import type { z } from "zod";
import { toDbDate, todayInKolkata } from "@/lib/dates";
import {
  CONSENT_NOTICE_VERSION,
  normalisePhone,
  type createChildSchema,
  type updateChildSchema,
} from "@/lib/validation";
import { audit } from "./audit";
import { ApiError } from "./errors";

export interface Actor {
  id: string;
  role: Role;
  ip: string | null;
}

export const SEARCH_LIMIT = 50;

const summary = {
  id: true,
  regNo: true,
  name: true,
  dob: true,
  sex: true,
  guardianName: true,
  guardianPhone: true,
  area: true,
  status: true,
} satisfies Prisma.ChildSelect;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** Newest first. Opted-out children are hidden unless an admin asks for them. */
export async function searchChildren(
  db: PrismaClient,
  actor: { role: Role },
  query: { q?: string; status?: ChildStatus },
) {
  if (query.status === "OPTED_OUT" && actor.role !== "ADMIN") {
    throw new ApiError(403, "FORBIDDEN", "Only an admin can list opted-out children");
  }
  const q = query.q?.trim();
  const phone = q ? normalisePhone(q) : "";
  const children = await db.child.findMany({
    where: {
      status: query.status ?? { not: "OPTED_OUT" },
      ...(q && {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { regNo: { contains: q, mode: "insensitive" } },
          ...(/^\d{4,}$/.test(phone) ? [{ guardianPhone: { contains: phone } }] : []),
        ],
      }),
    },
    select: summary,
    orderBy: [{ createdAt: "desc" }, { regNo: "desc" }],
    take: SEARCH_LIMIT,
  });
  return children.map((c) => ({ ...c, dob: isoDay(c.dob) }));
}

const MAX_AGE_YEARS = 18;

function checkDob(dob: string, today: string) {
  const oldest = `${Number(today.slice(0, 4)) - MAX_AGE_YEARS}${today.slice(4)}`;
  if (dob > today) throw new ApiError(400, "DOB_IN_FUTURE", "Date of birth is in the future");
  if (dob < oldest) throw new ApiError(400, "DOB_TOO_OLD", "Only children under 18 are registered");
}

export async function registerChild(
  db: PrismaClient,
  actor: Actor,
  input: z.infer<typeof createChildSchema>,
  today: string = todayInKolkata(),
) {
  checkDob(input.dob, today);
  const { consent: _consent, dob, ...fields } = input;

  return db.$transaction(async (tx) => {
    const twin = await tx.child.findFirst({
      where: {
        dob: toDbDate(dob),
        guardianPhone: fields.guardianPhone,
        name: { equals: fields.name, mode: "insensitive" },
      },
    });
    if (twin) {
      throw new ApiError(409, "ALREADY_REGISTERED", `Already registered as ${twin.regNo}`);
    }
    const [next] = await tx.$queryRaw<[{ n: bigint }]>`SELECT nextval('child_reg_no_seq') AS n`;
    const child = await tx.child.create({
      data: {
        ...fields,
        regNo: `VT-${String(next.n).padStart(6, "0")}`,
        dob: toDbDate(dob),
        consentAt: new Date(),
        consentNoticeVersion: CONSENT_NOTICE_VERSION,
      },
    });
    await audit(tx, {
      actorUserId: actor.id,
      action: "child.create",
      entity: "child",
      entityId: child.id,
      ip: actor.ip,
      meta: { consentNoticeVersion: CONSENT_NOTICE_VERSION },
    });
    return { ...child, dob };
  });
}

export async function updateChild(
  db: PrismaClient,
  actor: Actor,
  input: z.infer<typeof updateChildSchema>,
  today: string = todayInKolkata(),
) {
  const { id, dob, ...fields } = input;
  if (dob) checkDob(dob, today);

  return db.$transaction(
    async (tx) => {
      const child = await tx.child.findUniqueOrThrow({ where: { id } });
      if (child.status === "OPTED_OUT" && actor.role !== "ADMIN") {
        throw new ApiError(403, "FORBIDDEN", "Only an admin can change an opted-out record");
      }
      // Or the details just removed could be typed back in.
      if (child.anonymised) {
        throw new ApiError(409, "ANONYMISED", "This record has been anonymised");
      }
      const dobChanged = dob !== undefined && dob !== isoDay(child.dob);
      if (dobChanged) {
        const earlier = await tx.dose.findFirst({
          where: {
            childId: id,
            givenOn: { lt: toDbDate(dob) },
            cancelled: false,
            correction: { is: null },
          },
        });
        if (earlier) {
          throw new ApiError(409, "DOB_AFTER_DOSE", "A dose is recorded before that date of birth");
        }
      }
      const updated = await tx.child.update({
        where: { id },
        data: { ...fields, ...(dob && { dob: toDbDate(dob) }) },
      });
      await audit(tx, {
        actorUserId: actor.id,
        action: "child.update",
        entity: "child",
        entityId: id,
        ip: actor.ip,
        // Field names only, plus the changes that alter what is due or listed.
        meta: {
          fields: Object.keys(input).filter((k) => k !== "id"),
          ...(dobChanged && { dob: { from: isoDay(child.dob), to: dob } }),
          ...(fields.status && { status: { from: child.status, to: fields.status } }),
        },
      });
      return { ...updated, dob: isoDay(updated.dob) };
    },
    { isolationLevel: "Serializable" },
  );
}
