// Due-date maths. Pure functions: every date is a "YYYY-MM-DD" calendar day and
// every age comes from the schedule data passed in. Nothing here is stored.
import { addDays, daysBetween } from "./dates";

export interface ScheduleRule {
  id: string;
  earliestDays: number;
  recommendedDays: number;
  latestDays: number | null;
  minGapDays: number | null;
  /** The previous dose of the course. It always has a lower earliest age. */
  requiresId: string | null;
  active: boolean;
}

/** A dose that stands: not superseded by a correction and not cancelled. */
export interface GivenDose {
  id: string;
  rowId: string;
  givenOn: string;
}

export type DoseIssue = "TOO_EARLY" | "TOO_SOON" | "AFTER_LATEST";

/** MISSED: the latest age has passed, so the dose is no longer offered. */
export type DoseStatus = "DONE" | "NOT_YET_DUE" | "DUE" | "OVERDUE" | "MISSED";

export interface TimelineEntry {
  rowId: string;
  status: DoseStatus;
  /** First day it may be given. Null while waiting for the previous dose. */
  eligibleOn: string | null;
  dueOn: string | null;
  overdueFrom: string | null;
  lastDayOn: string | null;
  doneDoseId: string | null;
  invalidDoseIds: string[];
  waitingForRowId: string | null;
}

/** An invalid dose must be given again; AFTER_LATEST is only a note. */
export function isValidDose(issues: readonly DoseIssue[]): boolean {
  return !issues.includes("TOO_EARLY") && !issues.includes("TOO_SOON");
}

function later(a: string, b: string): string {
  return a > b ? a : b;
}

function assess(
  dob: string,
  rules: readonly ScheduleRule[],
  doses: readonly GivenDose[],
  repeatGapDays: number,
) {
  const ordered = [...rules].sort((a, b) => a.earliestDays - b.earliestDays);
  const byId = new Map(ordered.map((r) => [r.id, r]));
  const byRow = new Map<string, GivenDose[]>();
  for (const dose of [...doses].sort((a, b) => a.givenOn.localeCompare(b.givenOn))) {
    byRow.set(dose.rowId, [...(byRow.get(dose.rowId) ?? []), dose]);
  }

  const issues = new Map<string, DoseIssue[]>();
  const done = new Map<string, GivenDose>();

  /** When the nearest earlier dose of the course was given. */
  function previousOn(rule: ScheduleRule): string | null {
    let id = rule.requiresId;
    while (id) {
      const given = done.get(id) ?? byRow.get(id)?.at(-1);
      if (given) return given.givenOn;
      id = byId.get(id)?.requiresId ?? null;
    }
    return null;
  }

  for (const rule of ordered) {
    const previous = previousOn(rule);
    let lastInvalidOn: string | null = null;
    for (const dose of byRow.get(rule.id) ?? []) {
      const found: DoseIssue[] = [];
      const age = daysBetween(dob, dose.givenOn);
      if (age < rule.earliestDays) found.push("TOO_EARLY");
      const tooSoonAfterPrevious =
        previous !== null && daysBetween(previous, dose.givenOn) < (rule.minGapDays ?? 0);
      const tooSoonAfterInvalid =
        lastInvalidOn !== null &&
        daysBetween(lastInvalidOn, dose.givenOn) < (rule.minGapDays ?? repeatGapDays);
      if (tooSoonAfterPrevious || tooSoonAfterInvalid) found.push("TOO_SOON");
      if (rule.latestDays !== null && age > rule.latestDays) found.push("AFTER_LATEST");

      issues.set(dose.id, found);
      if (!isValidDose(found)) lastInvalidOn = dose.givenOn;
      else if (!done.has(rule.id)) done.set(rule.id, dose);
    }
  }

  return { ordered, byRow, issues, done, previousOn };
}

/** The problems with each recorded dose, by dose id. */
export function assessDoses(
  dob: string,
  rules: readonly ScheduleRule[],
  doses: readonly GivenDose[],
  repeatGapDays: number,
): Map<string, DoseIssue[]> {
  return assess(dob, rules, doses, repeatGapDays).issues;
}

export interface TimelineInput {
  dob: string;
  today: string;
  rules: readonly ScheduleRule[];
  doses: readonly GivenDose[];
  graceDays: number;
  repeatGapDays: number;
}

/** Where each dose of the schedule stands for one child, ordered by age. */
export function timeline(input: TimelineInput): TimelineEntry[] {
  const { dob, today, rules, doses, graceDays, repeatGapDays } = input;
  const { ordered, byRow, issues, done, previousOn } = assess(dob, rules, doses, repeatGapDays);
  const missed = new Set<string>();
  const entries: TimelineEntry[] = [];

  for (const rule of ordered) {
    const given = byRow.get(rule.id) ?? [];
    const invalid = given.filter((d) => !isValidDose(issues.get(d.id)!));
    const lastDayOn = rule.latestDays === null ? null : addDays(dob, rule.latestDays);
    const entry: TimelineEntry = {
      rowId: rule.id,
      status: "DONE",
      eligibleOn: null,
      dueOn: null,
      overdueFrom: null,
      lastDayOn,
      doneDoseId: done.get(rule.id)?.id ?? null,
      invalidDoseIds: invalid.map((d) => d.id),
      waitingForRowId: null,
    };

    if (entry.doneDoseId === null) {
      // A required dose that can no longer be given stops blocking this one.
      const required = rule.requiresId;
      if (required && !done.has(required) && !missed.has(required)) {
        entry.waitingForRowId = required;
      }

      let eligible = addDays(dob, rule.earliestDays);
      const previous = previousOn(rule);
      if (previous) eligible = later(eligible, addDays(previous, rule.minGapDays ?? 0));
      const lastInvalid = invalid.at(-1);
      if (lastInvalid) {
        eligible = later(eligible, addDays(lastInvalid.givenOn, rule.minGapDays ?? repeatGapDays));
      }

      if (lastDayOn !== null && (today > lastDayOn || eligible > lastDayOn)) {
        entry.status = "MISSED";
        entry.waitingForRowId = null;
        missed.add(rule.id);
      } else if (entry.waitingForRowId) {
        entry.status = "NOT_YET_DUE";
      } else {
        entry.eligibleOn = eligible;
        entry.dueOn = later(eligible, addDays(dob, rule.recommendedDays));
        entry.overdueFrom = addDays(entry.dueOn, graceDays + 1);
        if (today < eligible) entry.status = "NOT_YET_DUE";
        else entry.status = today < entry.overdueFrom ? "DUE" : "OVERDUE";
      }
    }

    if (rule.active || given.length > 0) entries.push(entry);
  }
  return entries;
}
