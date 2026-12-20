import { describe, expect, it } from "vitest";
import { coverage, courses, dropout, type CoverageChild, type CoverageRule } from "./coverage";

function rule(id: string, vaccineId: string, recommendedDays: number, requiresId: string | null) {
  return { id, vaccineId, recommendedDays, latestDays: null, requiresId, active: true };
}

const rules: CoverageRule[] = [
  rule("bcg", "BCG", 0, null),
  rule("p1", "PENTA", 42, null),
  rule("p2", "PENTA", 70, "p1"),
  rule("p3", "PENTA", 98, "p2"),
  // Follows another vaccine, so it is not part of that vaccine's course.
  rule("booster", "DPT", 480, "p3"),
];

const TODAY = "2026-12-20";

function child(dob: string, ...rows: string[]): CoverageChild {
  return { dob, givenRowIds: new Set(rows) };
}

describe("coverage", () => {
  it("counts only children past the recommended age and grace days", () => {
    const children = [
      child("2026-01-01", "p1"),
      child("2026-01-01"),
      // 49 days old: 42 + 7, so still only due.
      child("2026-11-01", "p1"),
    ];
    const p1 = coverage(rules, children, TODAY, 7).find((c) => c.rowId === "p1");
    expect(p1).toEqual({ rowId: "p1", eligible: 2, covered: 1, percent: 50 });
  });

  it("has no percentage when nobody is old enough", () => {
    const result = coverage(rules, [child("2026-12-19")], TODAY, 7);
    expect(result.every((c) => c.percent === null)).toBe(true);
  });

  it("leaves out inactive rows", () => {
    const off = rules.map((r) => (r.id === "bcg" ? { ...r, active: false } : r));
    expect(coverage(off, [], TODAY, 7).map((c) => c.rowId)).not.toContain("bcg");
  });
});

describe("dropout", () => {
  it("finds each course from the schedule", () => {
    expect(courses(rules).map((c) => [c.first.id, c.last.id])).toEqual([["p1", "p3"]]);
  });

  it("compares the last dose with the first among children old enough for the last", () => {
    const children = [
      child("2026-01-01", "p1", "p2", "p3"),
      child("2026-01-01", "p1", "p2"),
      child("2026-01-01", "p1"),
      child("2026-01-01"),
      // Too young for the third dose.
      child("2026-10-01", "p1"),
    ];
    expect(dropout(rules, children, TODAY, 7)).toEqual([
      { firstRowId: "p1", lastRowId: "p3", started: 3, finished: 1, percent: 67 },
    ]);
  });

  it("has no percentage when nobody started", () => {
    expect(dropout(rules, [], TODAY, 7)[0]?.percent).toBeNull();
  });
});
