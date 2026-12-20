// Coverage and dropout maths. Pure functions. Ages come from the schedule rows
// passed in, so no vaccine or age is named here.
import { daysBetween } from "./dates";

export interface CoverageRule {
  id: string;
  /** The vaccine the dose belongs to. */
  vaccineId: string;
  recommendedDays: number;
  latestDays: number | null;
  requiresId: string | null;
  active: boolean;
}

export interface CoverageChild {
  dob: string;
  /** Rows this child has a valid dose for. */
  givenRowIds: ReadonlySet<string>;
}

export interface Coverage {
  rowId: string;
  /** Children old enough that they should have had the dose by now. */
  eligible: number;
  covered: number;
  /** Whole percent. Null when nobody is old enough yet. */
  percent: number | null;
}

export interface Dropout {
  firstRowId: string;
  lastRowId: string;
  /** Children old enough for the last dose who had the first. */
  started: number;
  finished: number;
  /** Whole percent who started and did not finish. Null when nobody started. */
  percent: number | null;
}

function percentOf(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

/** Past the recommended age and the grace days, so no longer just "due". */
function oldEnough(dob: string, today: string, rule: CoverageRule, graceDays: number): boolean {
  return daysBetween(dob, today) > rule.recommendedDays + graceDays;
}

export function coverage(
  rules: readonly CoverageRule[],
  children: readonly CoverageChild[],
  today: string,
  graceDays: number,
): Coverage[] {
  return rules
    .filter((rule) => rule.active)
    .map((rule) => {
      let eligible = 0;
      let covered = 0;
      for (const child of children) {
        if (!oldEnough(child.dob, today, rule, graceDays)) continue;
        eligible += 1;
        if (child.givenRowIds.has(rule.id)) covered += 1;
      }
      return { rowId: rule.id, eligible, covered, percent: percentOf(covered, eligible) };
    });
}

/**
 * The first and last dose of each course. A course is the chain of doses of one
 * vaccine joined by "requires previous dose".
 */
export function courses(
  rules: readonly CoverageRule[],
): { first: CoverageRule; last: CoverageRule }[] {
  const active = rules.filter((rule) => rule.active);
  const byId = new Map(active.map((rule) => [rule.id, rule]));
  const previousOf = (rule: CoverageRule) => {
    const previous = rule.requiresId ? byId.get(rule.requiresId) : undefined;
    return previous?.vaccineId === rule.vaccineId ? previous : undefined;
  };
  const followed = new Set(active.map((rule) => previousOf(rule)?.id));

  const result: { first: CoverageRule; last: CoverageRule }[] = [];
  for (const last of active) {
    if (followed.has(last.id)) continue;
    let first = last;
    for (let previous = previousOf(first); previous; previous = previousOf(first)) {
      first = previous;
    }
    if (first !== last) result.push({ first, last });
  }
  return result;
}

export function dropout(
  rules: readonly CoverageRule[],
  children: readonly CoverageChild[],
  today: string,
  graceDays: number,
): Dropout[] {
  return courses(rules).map(({ first, last }) => {
    let started = 0;
    let finished = 0;
    for (const child of children) {
      if (!oldEnough(child.dob, today, last, graceDays)) continue;
      if (!child.givenRowIds.has(first.id)) continue;
      started += 1;
      if (child.givenRowIds.has(last.id)) finished += 1;
    }
    return {
      firstRowId: first.id,
      lastRowId: last.id,
      started,
      finished,
      percent: percentOf(started - finished, started),
    };
  });
}
