// Who is due or overdue, worked out for every active child at once. Nothing is
// stored: the status comes from the same rules as a child's own page.
import type { PrismaClient } from "@prisma/client";
import { callState, CALL_STATES, type CallOutcome, type CallState } from "@/lib/calls";
import { addDays, daysBetween, todayInKolkata } from "@/lib/dates";
import {
  dueInWindow,
  timeline,
  type DoseStatus,
  type GivenDose,
  type TimelineEntry,
} from "@/lib/schedule";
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

type ChildRow = Pick<
  DueChild,
  "regNo" | "name" | "dob" | "guardianName" | "guardianPhone" | "area"
> & { id: string };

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

// Reading every dose is the slowest part of the list, so the last read is kept
// until a dose is added. The database refuses to change or delete a dose, so the
// number of rows and the newest entry show whether anything has happened.
let lastRead: { version: string; byChild: Map<string, string> } | undefined;

/** Each child's standing doses as "rowId date,rowId date". */
async function standingText(db: PrismaClient): Promise<Map<string, string>> {
  // Asked before the doses, so that one added in between is read next time.
  const [{ version } = { version: "" }] = await db.$queryRaw<{ version: string }[]>`
    SELECT count(*)::text || ' ' || coalesce(max(created_at)::text, '') AS version FROM dose`;
  if (lastRead?.version === version) return lastRead.byChild;

  // One row per child: far quicker to read than one row per dose. The ORDER BY
  // makes the text the same on every read, which the remembering below relies on.
  const rows = await db.$queryRaw<{ child_id: string; given: string }[]>`
    SELECT d.child_id,
      string_agg(d.schedule_row_id || ' ' || d.given_on::text, ','
        ORDER BY d.schedule_row_id COLLATE "C", d.given_on) AS given
    FROM dose d
    WHERE NOT d.cancelled
      -- NOT IN, not NOT EXISTS: the few corrections are hashed once, which is
      -- about three times quicker with many doses. Keep the IS NOT NULL.
      AND d.id NOT IN (SELECT corrects_dose_id FROM dose WHERE corrects_dose_id IS NOT NULL)
    GROUP BY d.child_id`;
  lastRead = { version, byChild: new Map(rows.map((r) => [r.child_id, r.given])) };
  return lastRead.byChild;
}

function parseDoses(given: string | undefined): GivenDose[] {
  if (!given) return [];
  return given.split(",").map((entry, index) => {
    const [rowId, givenOn] = entry.split(" ") as [string, string];
    return { id: String(index), rowId, givenOn };
  });
}

/** The doses that count so far, by child. */
export async function standingDoses(db: PrismaClient): Promise<Map<string, GivenDose[]>> {
  const text = await standingText(db);
  return new Map([...text].map(([childId, given]) => [childId, parseDoses(given)]));
}

/** What the list needs to know about one child's schedule. */
interface Standing {
  dob: string;
  given: string;
  /** Doses still open: not given and not too late. */
  open: TimelineEntry[];
  lastDoseOn: string | null;
}

// A child's timeline depends only on the day, the schedule, the two settings, the
// birth date and the recorded doses. All of these are read afresh each time; only
// the arithmetic is remembered, and redone when any of them differs. Without
// this, 5,000 children take too long to work out on every page load.
const remembered = new Map<string, Map<string, Standing>>();
const REMEMBERED_CONTEXTS = 3; // today, and a session date or two

function rememberedFor(context: string): Map<string, Standing> {
  let children = remembered.get(context);
  if (!children) {
    if (remembered.size >= REMEMBERED_CONTEXTS) remembered.delete(remembered.keys().next().value!);
    children = new Map();
    remembered.set(context, children);
  }
  return children;
}

export async function dueList(db: PrismaClient, filter: DueFilter, today: string = todayInKolkata()) {
  const { from, to } = window(filter, today);
  // Plain SQL for children, doses and calls: a clinic has many of each.
  const area = filter.area ?? null;
  const [clinic, rows, children, dosesByChild, calls] = await Promise.all([
    db.clinic.findFirst(),
    loadRows(db),
    db.$queryRaw<ChildRow[]>`
      SELECT id, reg_no AS "regNo", name, dob::text AS dob, guardian_name AS "guardianName",
        guardian_phone AS "guardianPhone", area
      FROM child
      WHERE status = 'ACTIVE' AND (${area}::text IS NULL OR area = ${area})`,
    standingText(db),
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
  const { graceDays, repeatGapDays } = settings;
  const known = rememberedFor(JSON.stringify([today, rules, graceDays, repeatGapDays]));

  function standing(childId: string, dob: string): Standing {
    const given = dosesByChild.get(childId) ?? "";
    const before = known.get(childId);
    if (before && before.given === given && before.dob === dob) return before;
    const doses = parseDoses(given);
    const open = timeline({ dob, today, rules, doses, graceDays, repeatGapDays }).filter(
      (e) => e.status !== "DONE" && e.status !== "MISSED",
    );
    const lastDoseOn = doses.reduce<string | null>(
      (max, d) => (max === null || d.givenOn > max ? d.givenOn : max),
      null,
    );
    const result = { dob, given, open, lastDoseOn };
    known.set(childId, result);
    return result;
  }

  const overdue: DueChild[] = [];
  const due: DueChild[] = [];
  const repeats: DueChild[] = [];

  for (const child of children) {
    const { dob } = child;
    const { open, lastDoseOn } = standing(child.id, dob);
    const entries = open.filter((e) => {
      const row = rowById.get(e.rowId)!;
      return row.active && (!filter.vaccine || row.vaccine.code === filter.vaccine);
    });

    const late = entries.filter((e) => e.status === "OVERDUE");
    const soon = entries.filter((e) => dueInWindow(e, from, to));
    const again = entries.filter((e) => e.invalidDoseIds.length > 0);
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
