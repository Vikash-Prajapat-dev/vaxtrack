// Who is due or overdue, worked out for every active child at once. Nothing is
// stored: the status comes from the same rules as a child's own page.
import type { PrismaClient } from "@prisma/client";
import { callState, CALL_STATES, type CallOutcome, type CallState } from "@/lib/calls";
import { addDays, daysBetween, todayInKolkata } from "@/lib/dates";
import { dueInWindow, timeline, type DoseStatus, type GivenDose } from "@/lib/schedule";
import { readSettings } from "@/lib/settings";
import { loadRows, toRule, type Row } from "./doses";
import { ApiError } from "./errors";

export interface DueFilter {
  from?: string;
  to?: string;
  /** Vaccine code. */
  vaccine?: string;
  area?: string;
}

export interface DueDose {
  rowId: string;
  vaccineName: string;
  doseNo: number;
  status: DoseStatus;
  dueOn: string;
}

export interface LastCall {
  outcome: CallOutcome;
  on: string;
  nextFollowUp: string | null;
  note: string | null;
}

export interface DueChild {
  childId: string;
  regNo: string;
  name: string;
  dob: string;
  guardianName: string;
  guardianPhone: string;
  area: string;
  doses: DueDose[];
  lastCall: LastCall | null;
  callState: CallState;
}

const DEFAULT_WINDOW_DAYS = 6; // today and the six days after it
const MAX_WINDOW_DAYS = 366;

function window(filter: DueFilter, today: string) {
  const from = filter.from ?? today;
  const to = filter.to ?? addDays(from > today ? from : today, DEFAULT_WINDOW_DAYS);
  if (to < from || daysBetween(from, to) > MAX_WINDOW_DAYS) {
    throw new ApiError(400, "BAD_RANGE", "Choose an end date within a year after the start date");
  }
  return { from, to };
}

/** Longest waiting first, after the children whose follow-up date has come. */
function callOrder(a: DueChild, b: DueChild): number {
  const oldest = (c: DueChild) => c.doses.reduce((min, d) => (d.dueOn < min ? d.dueOn : min), "9999");
  return (
    CALL_STATES.indexOf(a.callState) - CALL_STATES.indexOf(b.callState) ||
    oldest(a).localeCompare(oldest(b)) ||
    a.name.localeCompare(b.name)
  );
}

/**
 * Who is expected on a day: doses due that day, plus children who said they
 * would come then, whatever they are late for.
 */
export async function sessionList(db: PrismaClient, date: string): Promise<DueChild[]> {
  const list = await dueList(db, { from: date, to: date }, date);
  const expected = new Map<string, DueChild>();
  const promised = [...list.overdue, ...list.due].filter(
    (c) => c.lastCall?.outcome === "WILL_COME" && c.lastCall.nextFollowUp === date,
  );
  for (const child of [...list.due, ...promised]) {
    const seen = expected.get(child.childId);
    if (!seen) expected.set(child.childId, { ...child, doses: [...child.doses] });
    else seen.doses.push(...child.doses.filter((d) => !seen.doses.some((s) => s.rowId === d.rowId)));
  }
  return [...expected.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The doses that count so far, for every active child. */
export async function standingDoses(db: PrismaClient): Promise<Map<string, GivenDose[]>> {
  // One row per child, "rowId date,rowId date": far quicker to read than one row
  // per dose.
  const rows = await db.$queryRaw<{ child_id: string; given: string }[]>`
    SELECT d.child_id,
      string_agg(d.schedule_row_id || ' ' || d.given_on::text, ',') AS given
    FROM dose d JOIN child c ON c.id = d.child_id
    WHERE c.status = 'ACTIVE' AND NOT d.cancelled
      AND NOT EXISTS (SELECT 1 FROM dose x WHERE x.corrects_dose_id = d.id)
    GROUP BY d.child_id`;
  return new Map(
    rows.map((d) => [
      d.child_id,
      d.given.split(",").map((entry, index) => {
        const [rowId, givenOn] = entry.split(" ") as [string, string];
        return { id: String(index), rowId, givenOn };
      }),
    ]),
  );
}

export async function dueList(db: PrismaClient, filter: DueFilter, today: string = todayInKolkata()) {
  const { from, to } = window(filter, today);
  // Plain SQL for doses and calls: a clinic has many of both.
  const [clinic, rows, children, dosesByChild, calls] = await Promise.all([
    db.clinic.findFirst(),
    loadRows(db),
    db.child.findMany({
      where: { status: "ACTIVE", ...(filter.area && { area: filter.area }) },
      select: {
        id: true,
        regNo: true,
        name: true,
        dob: true,
        guardianName: true,
        guardianPhone: true,
        area: true,
      },
    }),
    standingDoses(db),
    db.$queryRaw<
      {
        child_id: string;
        at: Date;
        outcome: CallOutcome;
        next_follow_up: string | null;
        note: string | null;
      }[]
    >`
      SELECT DISTINCT ON (child_id)
        child_id, at, outcome::text AS outcome, next_follow_up::text AS next_follow_up, note
      FROM call_log ORDER BY child_id, at DESC`,
  ]);

  const settings = readSettings(clinic?.settings);
  const rules = rows.map(toRule);
  const rowById = new Map<string, Row>(rows.map((r) => [r.id, r]));
  const callByChild = new Map(calls.map((c) => [c.child_id, c]));

  const overdue: DueChild[] = [];
  const due: DueChild[] = [];
  const repeats: DueChild[] = [];

  for (const child of children) {
    const given = dosesByChild.get(child.id) ?? [];
    const dob = child.dob.toISOString().slice(0, 10);
    const entries = timeline({
      dob,
      today,
      rules,
      doses: given,
      graceDays: settings.graceDays,
      repeatGapDays: settings.repeatGapDays,
    }).filter((e) => {
      const row = rowById.get(e.rowId)!;
      return row.active && (!filter.vaccine || row.vaccine.code === filter.vaccine);
    });

    const late = entries.filter((e) => e.status === "OVERDUE");
    const soon = entries.filter((e) => dueInWindow(e, from, to));
    const again = entries.filter(
      (e) => e.invalidDoseIds.length > 0 && e.status !== "DONE" && e.status !== "MISSED",
    );
    if (late.length + soon.length + again.length === 0) continue;

    const call = callByChild.get(child.id);
    const lastCall = call
      ? {
          outcome: call.outcome,
          on: todayInKolkata(call.at),
          nextFollowUp: call.next_follow_up,
          note: call.note,
        }
      : null;
    const lastDoseOn = given.reduce<string | null>(
      (max, d) => (max === null || d.givenOn > max ? d.givenOn : max),
      null,
    );

    const listed = (chosen: typeof entries): DueChild => ({
      childId: child.id,
      regNo: child.regNo,
      name: child.name,
      dob,
      guardianName: child.guardianName,
      guardianPhone: child.guardianPhone,
      area: child.area,
      lastCall,
      callState: callState(lastCall, lastDoseOn, today),
      doses: chosen.map((e) => {
        const row = rowById.get(e.rowId)!;
        return {
          rowId: e.rowId,
          vaccineName: row.vaccine.name,
          doseNo: row.doseNo,
          status: e.status,
          dueOn: e.dueOn ?? e.eligibleOn ?? today,
        };
      }),
    });
    if (late.length) overdue.push(listed(late));
    if (soon.length) due.push(listed(soon));
    if (again.length) repeats.push(listed(again));
  }

  return {
    today,
    from,
    to,
    overdue: overdue.sort(callOrder),
    due: due.sort(callOrder),
    /** Children with an invalid dose still to be repeated. */
    repeats: repeats.sort((a, b) => a.name.localeCompare(b.name)),
  };
}
